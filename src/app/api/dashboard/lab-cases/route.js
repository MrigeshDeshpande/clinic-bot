import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';

const VALID_STATUSES = ['sent', 'in_lab', 'ready', 'delivered', 'cancelled'];

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const tenant = await getRequestTenant(req);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'all';
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    const rows = await sql`
      SELECT
        lc.*,
        (
          SELECT MIN(a.date)
          FROM appointments a
          WHERE a.patient_id = lc.patient_id
            AND a.status = 'confirmed'
            AND a.date >= CURRENT_DATE
        ) AS next_appointment_date
      FROM lab_cases lc
      WHERE lc.clinic_id = ${tenant.clinicId}
      ORDER BY
        CASE lc.status
          WHEN 'sent' THEN 1
          WHEN 'in_lab' THEN 2
          WHEN 'ready' THEN 3
          WHEN 'delivered' THEN 4
          ELSE 5
        END,
        lc.due_date ASC NULLS LAST,
        lc.created_at DESC
      LIMIT 150
    `;

    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrowStr = tomorrowDate.toISOString().slice(0, 10);

    let dueAlertCount = 0;
    const enriched = rows.map(r => {
      const dueStr = r.due_date ? String(r.due_date).slice(0, 10) : null;
      const nextApptStr = r.next_appointment_date ? String(r.next_appointment_date).slice(0, 10) : null;
      const isPending = r.status === 'sent' || r.status === 'in_lab';
      const isUrgent = isPending && (
        (dueStr && dueStr <= tomorrowStr) ||
        (nextApptStr && nextApptStr <= tomorrowStr)
      );
      const isOverdue = isPending && dueStr && dueStr < todayStr;
      if (isUrgent) dueAlertCount += 1;
      return {
        ...r,
        is_urgent: Boolean(isUrgent),
        is_overdue: Boolean(isOverdue),
      };
    });

    const filtered = enriched.filter(r => {
      if (status !== 'all' && r.status !== status) return false;
      if (q) {
        const hay = `${r.patient_name || ''} ${r.patient_phone || ''} ${r.case_type || ''} ${r.lab_name || ''} ${r.tooth_number || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return NextResponse.json({
      cases: sanitizeResponse(filtered),
      dueAlertCount,
    });
  } catch (error) {
    logger.error('LAB_CASES_GET_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function POST(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const tenant = await getRequestTenant(req);
    const body = await req.json();
    const {
      patientId,
      patientName,
      patientPhone,
      appointmentId,
      toothNumber,
      caseType,
      labName,
      shade,
      dueDate,
      cost,
      notes,
    } = body;

    if (!patientName || !patientName.trim()) {
      return NextResponse.json({ error: 'Patient name is required' }, { status: 400 });
    }
    if (!caseType || !caseType.trim()) {
      return NextResponse.json({ error: 'Prosthesis / case type is required' }, { status: 400 });
    }

    const rows = await sql`
      INSERT INTO lab_cases (
        clinic_id, patient_id, patient_name, patient_phone, appointment_id,
        tooth_number, case_type, lab_name, shade,
        status, due_date, cost, notes
      )
      VALUES (
        ${tenant.clinicId},
        ${patientId || null},
        ${patientName.trim()},
        ${patientPhone || null},
        ${appointmentId || null},
        ${toothNumber || null},
        ${caseType.trim()},
        ${labName || null},
        ${shade || null},
        'sent',
        ${dueDate || null},
        ${cost ? Number(cost) : 0},
        ${notes || ''}
      )
      RETURNING *
    `;

    return NextResponse.json({ labCase: sanitizeResponse(rows[0]) }, { status: 201 });
  } catch (error) {
    logger.error('LAB_CASES_POST_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function PATCH(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const tenant = await getRequestTenant(req);
    const body = await req.json();
    const { id, status, labName, shade, dueDate, cost, notes } = body;

    if (!id) {
      return NextResponse.json({ error: 'Lab case id is required' }, { status: 400 });
    }
    if (status && !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const rows = await sql`
      UPDATE lab_cases
      SET
        status = COALESCE(${status || null}, status),
        received_date = CASE
          WHEN ${status || null} = 'ready' AND received_date IS NULL THEN CURRENT_DATE
          ELSE received_date
        END,
        lab_name = COALESCE(${labName !== undefined ? labName : null}, lab_name),
        shade = COALESCE(${shade !== undefined ? shade : null}, shade),
        due_date = COALESCE(${dueDate !== undefined ? dueDate : null}, due_date),
        cost = COALESCE(${cost !== undefined && cost !== '' ? Number(cost) : null}, cost),
        notes = COALESCE(${notes !== undefined ? notes : null}, notes),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Lab case not found' }, { status: 404 });
    }

    return NextResponse.json({ labCase: sanitizeResponse(rows[0]) });
  } catch (error) {
    logger.error('LAB_CASES_PATCH_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function DELETE(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }
    await sql`DELETE FROM lab_cases WHERE id = ${id}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('LAB_CASES_DELETE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
