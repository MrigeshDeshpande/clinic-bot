import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, checkBodySize, requirePermission, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { VISIT_MODES } from '@/lib/visitModes';
import { completeVisit } from '@/services/completeVisit';
import { createWalkIn } from '@/services/createWalkIn';
import { invalidateCache } from '@/lib/dataCache';

const VALID_MODES = new Set(Object.values(VISIT_MODES));

async function updateMedicineUsage(sql, medicines, clinicId) {
  if (!medicines || !Array.isArray(medicines) || medicines.length === 0) return;
  try {
    const rows = await sql`SELECT value FROM settings WHERE clinic_id = ${clinicId} AND key = 'medicines'`;
    if (rows.length === 0) return;
    const current = typeof rows[0].value === 'string' ? JSON.parse(rows[0].value) : rows[0].value;
    if (!current) return;
    const usage = current.usage || {};
    const now = new Date().toISOString();
    for (const med of medicines) {
      if (med.name) {
        const prev = usage[med.name];
        if (typeof prev === 'number') {
          usage[med.name] = { count: prev + 1, last_used_at: now };
        } else if (prev && typeof prev === 'object') {
          usage[med.name] = { count: (prev.count || 0) + 1, last_used_at: now };
        } else {
          usage[med.name] = { count: 1, last_used_at: now };
        }
      }
    }
    current.usage = usage;
    await sql`UPDATE settings SET value = ${JSON.stringify(current)}, updated_at = NOW() WHERE clinic_id = ${clinicId} AND key = 'medicines'`;
  } catch (e) {
    logger.warn('MEDICINE_USAGE_UPDATE_FAILED', { error: e.message });
  }
}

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
    const mode = body.mode;

    if (!mode || !VALID_MODES.has(mode)) {
      return NextResponse.json({ error: `Invalid or missing visit mode. Must be one of: ${Object.values(VISIT_MODES).join(', ')}` }, { status: 400 });
    }

    // Reception can log walk-ins and quick checkout, but clinical charting/edits require doctor or admin
    const isClinicalWrite =
      mode === VISIT_MODES.EDIT_COMPLETED_VISIT ||
      (Array.isArray(body.medicines) && body.medicines.length > 0) ||
      (Array.isArray(body.tooth_diagnoses) && body.tooth_diagnoses.length > 0);
    if (isClinicalWrite) {
      const roleErr = await requirePermission(tenant, 'visit');
      if (roleErr) return roleErr;
    }

    if (mode === VISIT_MODES.CREATE_WALK_IN) {
      const result = await createWalkIn(sql, { ...body, clinicId: tenant.clinicId });
      updateMedicineUsage(sql, body.medicines, tenant.clinicId);
      if (result.appointment?.patient_id) invalidateCache(`patient_detail:${tenant.clinicId}:${result.appointment.patient_id}`);
      return NextResponse.json({
        appointment: sanitizeResponse(result.appointment),
        patient_name: result.patient_name,
        treatment: result.treatment,
        fees: result.fees,
      });
    }

    if (!body.appointmentId) {
      return NextResponse.json({ error: 'appointmentId is required for ' + mode }, { status: 400 });
    }

    const appointment = await completeVisit(sql, { ...body, clinicId: tenant.clinicId });
    updateMedicineUsage(sql, body.medicines, tenant.clinicId);
    if (appointment?.patient_id) invalidateCache(`patient_detail:${tenant.clinicId}:${appointment.patient_id}`);
    return NextResponse.json({ appointment: sanitizeResponse(appointment) });
  } catch (error) {
    if (error.status) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('DASHBOARD_VISIT_ERROR', { error: error.message });
    return jsonError(error);
  }
}
