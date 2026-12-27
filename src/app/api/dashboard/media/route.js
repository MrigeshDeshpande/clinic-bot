import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { uploadToR2, r2Configured } from '@/lib/r2';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const tenant = await getRequestTenant(req);
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const typeFilter = searchParams.get('type') || 'all';
    const sourceFilter = searchParams.get('source') || 'all';
    const patientIdFilter = searchParams.get('patientId') || '';

    // 1. Fetch from media_assets joined with appointments & patients
    const assetRows = await sql`
      SELECT
        ma.id,
        ma.r2_key,
        ma.media_type,
        ma.mime_type,
        ma.source,
        ma.uploaded_by_type,
        ma.clinical_tag,
        ma.size_bytes,
        ma.created_at,
        a.id AS appointment_id,
        a.date AS appointment_date,
        a.treatment,
        COALESCE(p.id, ma.patient_id, a.patient_id) AS patient_id,
        COALESCE(p.name, a.patient_name, 'Unknown') AS patient_name,
        COALESCE(p.phone, a.patient_phone, '') AS patient_phone
      FROM media_assets ma
      LEFT JOIN appointments a ON a.id = ma.appointment_id
      LEFT JOIN patients p ON p.id = COALESCE(ma.patient_id, a.patient_id)
      WHERE COALESCE(ma.clinic_id, a.clinic_id) = ${tenant.clinicId}
      ORDER BY ma.created_at DESC
      LIMIT 200
    `;

    // 2. Fetch prescriptions & compiled PDFs from appointments
    const docRows = await sql`
      SELECT
        a.id AS appointment_id,
        a.date AS appointment_date,
        a.treatment,
        a.prescription_key,
        a.compiled_document_key,
        a.chit_media,
        a.updated_at AS created_at,
        COALESCE(p.id, a.patient_id) AS patient_id,
        COALESCE(p.name, a.patient_name, 'Unknown') AS patient_name,
        COALESCE(p.phone, a.patient_phone, '') AS patient_phone
      FROM appointments a
      LEFT JOIN patients p ON p.id = a.patient_id
      WHERE a.clinic_id = ${tenant.clinicId}
        AND (
          a.prescription_key IS NOT NULL
          OR a.compiled_document_key IS NOT NULL
          OR (a.chit_media IS NOT NULL AND array_length(a.chit_media, 1) > 0)
        )
      ORDER BY a.updated_at DESC
      LIMIT 100
    `;

    const seenKeys = new Set();
    const items = [];

    for (const r of assetRows) {
      if (!r.r2_key || seenKeys.has(r.r2_key)) continue;
      seenKeys.add(r.r2_key);
      const isPdf = r.mime_type === 'application/pdf' || r.r2_key.endsWith('.pdf');
      items.push({
        id: r.id,
        r2_key: r.r2_key,
        media_type: isPdf ? 'pdf' : (r.media_type || 'file'),
        mime_type: r.mime_type,
        source: r.source || 'dashboard',
        uploaded_by_type: r.uploaded_by_type || 'system',
        clinical_tag: r.clinical_tag || null,
        size_bytes: r.size_bytes,
        created_at: r.created_at,
        appointment_id: r.appointment_id,
        appointment_date: r.appointment_date,
        treatment: r.treatment,
        patient_id: r.patient_id,
        patient_name: r.patient_name,
        patient_phone: r.patient_phone,
      });
    }

    for (const d of docRows) {
      if (d.prescription_key && !seenKeys.has(d.prescription_key)) {
        seenKeys.add(d.prescription_key);
        items.push({
          id: `rx-${d.appointment_id}`,
          r2_key: d.prescription_key,
          media_type: 'pdf',
          mime_type: 'application/pdf',
          source: 'prescription',
          uploaded_by_type: 'doctor',
          size_bytes: null,
          created_at: d.created_at,
          appointment_id: d.appointment_id,
          appointment_date: d.appointment_date,
          treatment: d.treatment || 'Prescription',
          patient_id: d.patient_id,
          patient_name: d.patient_name,
          patient_phone: d.patient_phone,
        });
      }
      if (d.compiled_document_key && !seenKeys.has(d.compiled_document_key)) {
        seenKeys.add(d.compiled_document_key);
        items.push({
          id: `doc-${d.appointment_id}`,
          r2_key: d.compiled_document_key,
          media_type: 'pdf',
          mime_type: 'application/pdf',
          source: 'compiled',
          uploaded_by_type: 'system',
          size_bytes: null,
          created_at: d.created_at,
          appointment_id: d.appointment_id,
          appointment_date: d.appointment_date,
          treatment: d.treatment || 'Visit Summary PDF',
          patient_id: d.patient_id,
          patient_name: d.patient_name,
          patient_phone: d.patient_phone,
        });
      }
      if (Array.isArray(d.chit_media)) {
        for (const key of d.chit_media) {
          if (!key || seenKeys.has(key)) continue;
          seenKeys.add(key);
          const isPdf = key.toLowerCase().endsWith('.pdf');
          const isAudio = /\.(ogg|mp3|wav|webm|m4a)$/i.test(key);
          items.push({
            id: `chit-${d.appointment_id}-${key}`,
            r2_key: key,
            media_type: isPdf ? 'pdf' : isAudio ? 'audio' : 'photo',
            mime_type: isPdf ? 'application/pdf' : isAudio ? 'audio/ogg' : 'image/jpeg',
            source: key.startsWith('dashboard/') ? 'dashboard' : 'whatsapp',
            uploaded_by_type: key.startsWith('dashboard/') ? 'doctor' : 'patient',
            size_bytes: null,
            created_at: d.created_at,
            appointment_id: d.appointment_id,
            appointment_date: d.appointment_date,
            treatment: d.treatment,
            patient_id: d.patient_id,
            patient_name: d.patient_name,
            patient_phone: d.patient_phone,
          });
        }
      }
    }

    items.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

    const qLower = q.toLowerCase();
    const filtered = items.filter(item => {
      if (patientIdFilter && item.patient_id !== patientIdFilter) return false;
      if (typeFilter !== 'all' && item.media_type !== typeFilter) return false;
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (qLower) {
        const nameMatch = (item.patient_name || '').toLowerCase().includes(qLower);
        const phoneMatch = (item.patient_phone || '').toLowerCase().includes(qLower);
        const treatMatch = (item.treatment || '').toLowerCase().includes(qLower);
        if (!nameMatch && !phoneMatch && !treatMatch) return false;
      }
      return true;
    });

    return NextResponse.json({ media: sanitizeResponse(filtered.slice(0, 120)) });
  } catch (error) {
    logger.error('MEDIA_HUB_LIST_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function POST(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    if (!r2Configured()) {
      console.log('[MEDIA_API] R2 not configured — check env vars');
      return NextResponse.json({ error: 'R2 storage not configured' }, { status: 500 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const appointmentId = formData.get('appointmentId');
    const rawTag = formData.get('clinicalTag');
    const clinicalTag = ['pre_op', 'post_op'].includes(rawTag) ? rawTag : null;

    console.log('[MEDIA_API] Received:', { fileName: file?.name, fileType: file?.type, fileSize: file?.size, appointmentId });

    if (!file || !appointmentId) {
      console.log('[MEDIA_API] Missing file or appointmentId');
      return NextResponse.json({ error: 'file and appointmentId required' }, { status: 400 });
    }

    const mimeType = file.type || '';
    const ALLOWED_MIME_TYPES = ['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','audio/mpeg','audio/ogg','audio/wav','audio/webm','video/mp4','video/webm','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      console.log('[MEDIA_API] Rejected file type:', mimeType);
      return NextResponse.json({ error: `File type ${mimeType} not allowed` }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    if (buffer.length > MAX_FILE_SIZE) {
      console.log('[MEDIA_API] File too large:', buffer.length);
      return NextResponse.json({ error: 'File exceeds 10MB limit' }, { status: 400 });
    }
    const ext = mimeType.split('/')[1] || 'bin';
    const mediaType = mimeType.startsWith('image/') ? 'photo' : mimeType.startsWith('audio/') ? 'audio' : 'file';
    const timestamp = Date.now();
    const key = `dashboard/${appointmentId}/${timestamp}_${mediaType}.${ext}`;

    console.log('[MEDIA_API] Uploading to R2:', key);
    const uploaded = await uploadToR2({ key, buffer, contentType: mimeType });
    if (!uploaded) {
      console.log('[MEDIA_API] R2 upload returned null/false');
      return NextResponse.json({ error: 'Upload to R2 failed' }, { status: 500 });
    }
    console.log('[MEDIA_API] R2 upload success:', key);

    const sql = getSql();
    if (sql) {
      await sql.begin(async (tx) => {
        const [appt] = await tx`
          SELECT patient_id FROM appointments WHERE id = ${appointmentId}
        `;

        await tx`
          UPDATE appointments
          SET chit_media = array_append(coalesce(chit_media, '{}'), ${key}),
              compiled_document_key = NULL,
              updated_at = NOW()
          WHERE id = ${appointmentId}
        `;

        const [asset] = await tx`
          INSERT INTO media_assets (appointment_id, patient_id, uploaded_by_type, media_type, mime_type, r2_key, clinical_tag, size_bytes, source)
          VALUES (${appointmentId}, ${appt?.patient_id || null}, 'system', ${mediaType}, ${mimeType}, ${key}, ${clinicalTag}, ${buffer.length}, 'dashboard')
          ON CONFLICT (r2_key) DO UPDATE SET clinical_tag = COALESCE(EXCLUDED.clinical_tag, media_assets.clinical_tag)
          RETURNING id
        `;

        console.log('[MEDIA_API] DB updated for appointment:', appointmentId);
        logger.info('MEDIA_ASSET_CREATED', {
          appointmentId,
          mediaAssetId: asset?.id ?? null,
          source: 'dashboard',
          r2Key: key,
          inserted: !!asset,
        });
      });
    } else {
      console.log('[MEDIA_API] No DB — skipped chit_media update');
    }

    return NextResponse.json({ key, mediaType, clinicalTag, appointmentId });
  } catch (error) {
    console.error('[MEDIA_API] Unexpected error:', error);
    logger.error('DASHBOARD_MEDIA_UPLOAD_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function PATCH(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const body = await req.json();
    const { id, r2Key, clinicalTag } = body;
    const validTag = ['pre_op', 'post_op'].includes(clinicalTag) ? clinicalTag : null;

    if (!id && !r2Key) {
      return NextResponse.json({ error: 'id or r2Key is required' }, { status: 400 });
    }

    if (id && !String(id).startsWith('chit-') && !String(id).startsWith('rx-') && !String(id).startsWith('doc-')) {
      await sql`
        UPDATE media_assets SET clinical_tag = ${validTag} WHERE id = ${id}
      `;
    } else if (r2Key) {
      await sql`
        UPDATE media_assets SET clinical_tag = ${validTag} WHERE r2_key = ${r2Key}
      `;
    }

    return NextResponse.json({ success: true, clinicalTag: validTag });
  } catch (error) {
    logger.error('MEDIA_TAG_UPDATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
