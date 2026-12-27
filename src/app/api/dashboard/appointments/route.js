import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, checkBodySize, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { getClinicDateStr, getClinicMinutes } from '@/lib/clinicTime';
import { CLINIC } from '@/config/clinic';
import { normalizePhone, findPatientByPhone } from '@/db/repositories/patientRepository';

export async function POST(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  const sizeErr = checkBodySize(req);
  if (sizeErr) return sizeErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const body = await req.json();
    let { patientId: bodyPatientId, patientName, patientPhone, patientAge, patientSex, date, time, treatment, location } = body;
    if (patientPhone) patientPhone = patientPhone.replace(/\D/g, '');

    if (!patientName || !date || !time) {
      return NextResponse.json({ error: 'patientName, date, and time are required' }, { status: 400 });
    }

    // Reject past-time bookings in clinic timezone
    if (date === getClinicDateStr()) {
      const [h, m] = time.split(':').map(Number);
      const timeMinutes = h * 60 + m;
      if (timeMinutes <= getClinicMinutes()) {
        return NextResponse.json({ error: 'That time has already passed today.' }, { status: 400 });
      }
    }

    let resolvedPhone = patientPhone || null;

    // Find or create patient record
    let patientId = null;
    if (bodyPatientId) {
      patientId = bodyPatientId;
      const pat = await sql`SELECT wa_id FROM patients WHERE id = ${bodyPatientId} AND clinic_id = ${tenant.clinicId} LIMIT 1`;
      if (pat.length > 0 && pat[0].wa_id) {
        resolvedPhone = pat[0].wa_id.replace(/\D/g, '');
      }
    } else if (patientPhone) {
      const normalizedLookup = normalizePhone(patientPhone);
      const existing = normalizedLookup
        ? await sql`SELECT id, wa_id FROM patients WHERE phone = ${normalizedLookup} AND clinic_id = ${tenant.clinicId} LIMIT 1`
        : [];
      if (existing && existing.length > 0) {
        patientId = existing[0].id;
        if (existing[0].wa_id) resolvedPhone = existing[0].wa_id.replace(/\D/g, '');
        // Update age/sex if provided
        const ageVal = patientAge ? parseInt(patientAge, 10) : null;
        if (ageVal || patientSex) {
          const updates = [];
          if (ageVal) updates.push(sql`age = ${ageVal}`);
          if (patientSex) updates.push(sql`sex = ${patientSex}`);
          if (updates.length > 0) {
            await sql`UPDATE patients SET ${sql(updates)} WHERE id = ${patientId}`;
          }
          // Invalidate cached prescriptions for this patient
          await sql`UPDATE appointments SET prescription_key = NULL, compiled_document_key = NULL, updated_at = NOW() WHERE patient_id = ${patientId} AND clinic_id = ${tenant.clinicId} AND prescription_key IS NOT NULL`;
        }
      } else {
        const ageVal = patientAge ? parseInt(patientAge, 10) : null;
        const normalizedNewPhone = normalizePhone(patientPhone);
        const existingByPhone = await findPatientByPhone(normalizedNewPhone, tenant.clinicId);
        if (existingByPhone) {
          await sql`
            UPDATE patients SET name = COALESCE(NULLIF(${patientName}, ''), name), updated_at = NOW()
            WHERE id = ${existingByPhone.id}
          `;
          patientId = existingByPhone.id;
        } else {
          const cols = ['clinic_id', 'name', 'phone', 'wa_id'];
          const vals = [tenant.clinicId, patientName, normalizedNewPhone, patientPhone];
          const placeholders = ['$1', '$2', '$3', '$4'];
          let idx = 5;
          if (ageVal) { cols.push('age'); vals.push(ageVal); placeholders.push(`$${idx++}`); }
          if (patientSex) { cols.push('sex'); vals.push(patientSex); placeholders.push(`$${idx++}`); }
          const created = await sql.unsafe(
            `INSERT INTO patients (${cols.join(', ')})
             VALUES (${placeholders.join(', ')})
             RETURNING id`,
            vals
          );
          if (created && created.length > 0) patientId = created[0].id;
        }
      }
    }

    // Derive treatments array from single treatment string
    const treatmentsArr = treatment ? [treatment] : [];

    const rows = await sql`
      INSERT INTO appointments (clinic_id, logical_id, version, wa_id, patient_name, patient_phone, patient_id, date, time, treatment, treatments, status, location)
      SELECT ${tenant.clinicId}, gen_random_uuid(), 1, ${resolvedPhone || `w-${Date.now()}`}, ${patientName}, ${resolvedPhone || null}, ${patientId}, ${date}::date, ${time}, ${treatment || null}, ${JSON.stringify(treatmentsArr)}, 'confirmed', ${location || ''}
      WHERE NOT EXISTS (
        SELECT 1 FROM appointments
        WHERE clinic_id = ${tenant.clinicId} AND date = ${date}::date AND time = ${time} AND status = 'confirmed'
      )
      RETURNING *
    `;

    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: 'This slot is already booked' }, { status: 409 });
    }

    logger.info('QUICK_BOOK_DASHBOARD', { patientName, date, time, treatment });
    return NextResponse.json({ appointment: sanitizeResponse(rows[0] || null) });
  } catch (error) {
    logger.error('QUICK_BOOK_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const date = searchParams.get('date');
    const scope = searchParams.get('scope');
    const dateFrom = searchParams.get('from');
    const dateTo = searchParams.get('to');

    // Range query (for week view)
    if (dateFrom && dateTo) {
      const rows = await sql`
        SELECT a.id, a.logical_id, a.wa_id,
               COALESCE(p.name, a.patient_name) AS patient_name,
               a.patient_phone, a.patient_id, a.date::text AS date, a.time, a.treatment,
               a.treatments,
               a.status, a.arrival_status, a.arrived_at, a.called_at, a.is_priority,
               a.consultation_fee, a.treatment_charges, a.medicine_charges,
               a.diagnosis, a.medicines, a.notes,
               a.follow_up_date, a.follow_up_instructions, a.follow_up_status, a.follow_up_reason, a.follow_up_created_by,
               (a.follow_up_date - CURRENT_DATE)::int AS followup_days_remaining,
               a.advice_selected, a.diagnosis_selected, a.tooth_diagnoses,
               a.location, p.location AS patient_location,
               a.payment_status, a.payment_method, a.transaction_id, a.paid_amount, a.paid_at,
               a.chit_media, a.prescription_key, a.created_at, a.updated_at
        FROM appointments a
        LEFT JOIN patients p ON p.id = a.patient_id
        WHERE a.clinic_id = ${tenant.clinicId}
          AND a.date >= ${dateFrom}::date AND a.date <= ${dateTo}::date
          AND a.status IN ('confirmed', 'completed', 'no_show')
        ORDER BY a.date ASC, a.time ASC
      `;
      return NextResponse.json({ appointments: sanitizeResponse(rows || []) });
    }

    // Single appointment by ID
    if (id) {
      const rows = await sql`
        SELECT a.id, a.logical_id, a.wa_id,
               COALESCE(p.name, a.patient_name) AS patient_name,
               a.patient_phone, a.patient_id, a.date::text AS date, a.time, a.treatment,
               a.treatments,
         a.status, a.arrival_status, a.arrived_at, a.called_at, a.is_priority,
               a.consultation_fee, a.treatment_charges, a.medicine_charges,
               a.diagnosis, a.medicines, a.notes, a.follow_up_date, a.follow_up_instructions, a.follow_up_status, a.follow_up_reason, a.follow_up_created_by,
               (a.follow_up_date - CURRENT_DATE)::int AS followup_days_remaining,
               a.chit_media, a.prescription_key, a.location, a.created_at, a.updated_at,
               a.advice_selected, a.diagnosis_selected, a.tooth_diagnoses,
               a.payment_status, a.payment_method, a.transaction_id, a.paid_amount
        FROM appointments a
        LEFT JOIN patients p ON p.id = a.patient_id
        WHERE a.id = ${id} AND a.clinic_id = ${tenant.clinicId}
        LIMIT 1
      `;
      if (!rows || rows.length === 0) {
        return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
      }
      return NextResponse.json({ appointment: sanitizeResponse(rows[0]) });
    }

    const isFutureScope = scope === 'future';
    const targetDate = date || new Date().toISOString().slice(0, 10);

    const [appointments, totalsRaw] = await Promise.all(
      isFutureScope
        ? [
            sql`
              SELECT a.id, a.logical_id, a.wa_id,
                     COALESCE(p.name, a.patient_name) AS patient_name,
                     a.patient_phone, a.patient_id, a.date::text AS date, a.time, a.treatment,
                     a.treatments,
                     a.status, a.arrival_status, a.arrived_at, a.called_at, a.is_priority,
                     a.consultation_fee, a.treatment_charges, a.medicine_charges,
                     a.diagnosis, a.medicines, a.notes,
                     a.follow_up_date, a.follow_up_instructions, a.follow_up_status, a.follow_up_reason, a.follow_up_created_by,
               (a.follow_up_date - CURRENT_DATE)::int AS followup_days_remaining,
                     a.advice_selected, a.diagnosis_selected, a.tooth_diagnoses,
                     a.location, p.location AS patient_location,
                     a.payment_status, a.payment_method, a.transaction_id, a.paid_amount, a.paid_at,
                     a.chit_media, a.prescription_key, a.created_at, a.updated_at
              FROM appointments a
              LEFT JOIN patients p ON p.id = a.patient_id
              WHERE a.clinic_id = ${tenant.clinicId}
                AND a.date >= CURRENT_DATE
                AND a.status IN ('confirmed', 'completed', 'no_show')
              ORDER BY a.date ASC, a.time ASC
            `,
            sql`
              SELECT
                COUNT(*) FILTER (WHERE a.status = 'confirmed' AND a.arrival_status != 'called') AS waiting,
                COUNT(*) FILTER (WHERE a.status = 'confirmed' AND a.arrival_status = 'called') AS in_session,
                COUNT(*) FILTER (WHERE a.status = 'confirmed') AS confirmed,
                COUNT(*) FILTER (WHERE a.status = 'completed') AS completed,
                COUNT(*) FILTER (WHERE a.status = 'no_show') AS no_show,
                COUNT(*) FILTER (WHERE a.status = 'cancelled') AS cancelled
              FROM appointments a
              WHERE a.clinic_id = ${tenant.clinicId}
                AND a.date >= CURRENT_DATE
                AND a.status IN ('confirmed', 'completed', 'no_show', 'cancelled')
            `,
          ]
        : [
            sql`
              SELECT a.id, a.logical_id, a.wa_id,
                     COALESCE(p.name, a.patient_name) AS patient_name,
                     a.patient_phone, a.patient_id, a.date::text AS date, a.time, a.treatment,
                     a.treatments,
                     a.status, a.arrival_status, a.arrived_at, a.called_at, a.is_priority,
                     a.consultation_fee, a.treatment_charges, a.medicine_charges,
                     a.diagnosis, a.medicines, a.notes,
                     a.follow_up_date, a.follow_up_instructions, a.follow_up_status, a.follow_up_reason, a.follow_up_created_by,
               (a.follow_up_date - CURRENT_DATE)::int AS followup_days_remaining,
                     a.advice_selected, a.diagnosis_selected, a.tooth_diagnoses,
                     a.location, p.location AS patient_location,
                     a.payment_status, a.payment_method, a.transaction_id, a.paid_amount, a.paid_at,
                     a.chit_media, a.prescription_key, a.created_at, a.updated_at
              FROM appointments a
              LEFT JOIN patients p ON p.id = a.patient_id
              WHERE a.clinic_id = ${tenant.clinicId}
                AND a.date = ${targetDate}
                AND a.status IN ('confirmed', 'completed', 'no_show')
              ORDER BY a.time ASC
            `,
            sql`
              SELECT
                COUNT(*) FILTER (WHERE a.status = 'confirmed' AND a.arrival_status != 'called') AS waiting,
                COUNT(*) FILTER (WHERE a.status = 'confirmed' AND a.arrival_status = 'called') AS in_session,
                COUNT(*) FILTER (WHERE a.status = 'confirmed') AS confirmed,
                COUNT(*) FILTER (WHERE a.status = 'completed') AS completed,
                COUNT(*) FILTER (WHERE a.status = 'no_show') AS no_show,
                COUNT(*) FILTER (WHERE a.status = 'cancelled') AS cancelled
              FROM appointments a
              WHERE a.clinic_id = ${tenant.clinicId}
                AND a.date = ${targetDate}
                AND a.status IN ('confirmed', 'completed', 'no_show', 'cancelled')
            `,
          ]
    );

    return NextResponse.json({ appointments: sanitizeResponse(appointments || []), totals: totalsRaw[0] || {} });
  } catch (error) {
    logger.error('DASHBOARD_APPOINTMENTS_ERROR', { error: error.message });
    return jsonError(error);
  }
}
