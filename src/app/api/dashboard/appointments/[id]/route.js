import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, checkBodySize, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { cancelAppointment } from '@/services/cancelAppointment';

export async function PATCH(req, { params }) {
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
    const { id } = await params;
    const body = await req.json();

    // Delegate cancellation to the domain service
    if (body.status === 'cancelled') {
      const { cancellation_reason } = body;
      const result = await cancelAppointment(sql, id, cancellation_reason, tenant.clinicId);
      return NextResponse.json({ appointment: sanitizeResponse(result) });
    }

    // Generic field update (non-cancellation)
    const allowed = ['patient_name', 'patient_phone', 'treatment',
      'consultation_fee', 'treatment_charges', 'medicine_charges', 'location',
      'diagnosis', 'medicines', 'notes', 'follow_up_date', 'follow_up_instructions',
      'treatments', 'advice_selected', 'diagnosis_selected',
      'payment_status', 'payment_method', 'transaction_id', 'paid_amount',
      'status'];

    // Validate status transitions
    const VALID_TRANSITIONS = {
      confirmed: ['no_show'],
      completed: ['confirmed'],
      no_show: ['confirmed'],
    };

    if (body.status !== undefined && body.status !== 'cancelled') {
      const [current] = await sql`
        SELECT status FROM appointments WHERE id = ${id} AND clinic_id = ${tenant.clinicId}
      `;
      if (!current) {
        return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
      }
      const allowedTargets = VALID_TRANSITIONS[current.status];
      if (!allowedTargets || !allowedTargets.includes(body.status)) {
        return NextResponse.json({
          error: `Cannot change status from '${current.status}' to '${body.status}'.`,
        }, { status: 400 });
      }
    }

    const setClauses = [];
    const values = [];
    let idx = 1;

    for (const key of allowed) {
      if (body[key] !== undefined) {
        const col = key.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
        setClauses.push(`${col} = $${idx++}`);
        if (key === 'medicines' || key === 'treatments') {
          values.push(JSON.stringify(body[key]));
        } else if (key.endsWith('_fee') || key.endsWith('_charges')) {
          values.push(parseInt(body[key], 10) || 0);
        } else {
          values.push(body[key]);
        }
      }
    }

    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    setClauses.push('prescription_key = NULL', 'compiled_document_key = NULL', 'updated_at = NOW()');
    values.push(id, tenant.clinicId);

    const updRes = await sql.unsafe(
      `UPDATE appointments SET ${setClauses.join(', ')} WHERE id = $${idx} AND clinic_id = $${idx + 1}`,
      values
    );
    if (updRes.count === 0) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    const [updated] = await sql`
      SELECT id, logical_id, wa_id, patient_name, patient_phone, patient_id,
             date, time, treatment, treatments, diagnosis, medicines, status,
             consultation_fee, treatment_charges, medicine_charges, location,
             arrival_status, is_priority, notes, chit_media,
             follow_up_date, follow_up_instructions, advice_selected, diagnosis_selected,
             payment_status, payment_method, transaction_id, paid_amount,
             prescription_key, created_at, updated_at
      FROM appointments WHERE id = ${id}
    `;

    return NextResponse.json({ appointment: sanitizeResponse(updated) });
  } catch (error) {
    if (error.status) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('APPOINTMENT_PATCH_ERROR', { error: error.message });
    return jsonError(error);
  }
}
