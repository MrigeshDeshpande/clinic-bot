import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, jsonError } from '@/lib/apiAuth';

export async function PATCH(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const body = await req.json();
    const { appointmentId, arrivalStatus } = body;

    if (!appointmentId) {
      return NextResponse.json({ error: 'appointmentId required' }, { status: 400 });
    }

    const validStatuses = ['scheduled', 'arrived', 'called', 'completed'];
    if (arrivalStatus && !validStatuses.includes(arrivalStatus)) {
      return NextResponse.json({ error: 'Invalid arrival status' }, { status: 400 });
    }

    // Fetch current state to validate transitions
    const current = await sql`SELECT status, arrival_status FROM appointments WHERE id = ${appointmentId} AND clinic_id = ${tenant.clinicId}`;
    if (!current || current.length === 0) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }
    
    const { status, arrival_status: currentArrival } = current[0];

    // Prevent queue updates on terminal appointment states
    if (['cancelled', 'no_show', 'superseded', 'completed'].includes(status)) {
      return NextResponse.json({ error: 'Cannot update arrival status of a finalized appointment' }, { status: 400 });
    }

    // Prevent invalid backwards transitions
    if (arrivalStatus && currentArrival === 'called' && arrivalStatus !== 'called') {
      return NextResponse.json({ error: 'Cannot move a called appointment back to waiting or scheduled' }, { status: 400 });
    }

    // Build SET clause manually — @neondatabase/serverless does not support sql.join
    const setClauses = [];
    const params = [];
    let p = 1;

    if (arrivalStatus) {
      setClauses.push(`arrival_status = $${p++}`);
      params.push(arrivalStatus);
    }
    if (arrivalStatus === 'arrived') {
      setClauses.push('arrived_at = NOW()');
    }
    if (arrivalStatus === 'called') {
      setClauses.push('called_at = NOW()');
    }

    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    setClauses.push('updated_at = NOW()');
    params.push(appointmentId, tenant.clinicId);

    await sql.unsafe(`UPDATE appointments SET ${setClauses.join(', ')} WHERE id = $${p} AND clinic_id = $${p + 1}`, params);

    const updated = await sql`
      SELECT id, status, arrival_status, arrived_at, called_at
      FROM appointments WHERE id = ${appointmentId}
    `;

    return NextResponse.json({ appointment: updated[0] || null });
  } catch (error) {
    logger.error('ARRIVAL_UPDATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
