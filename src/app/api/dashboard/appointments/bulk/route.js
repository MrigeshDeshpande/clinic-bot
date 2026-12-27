import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, jsonError } from '@/lib/apiAuth';

export async function POST(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const action = searchParams.get('action');

    if (!date || !action) {
      return NextResponse.json({ error: 'date and action parameters are required' }, { status: 400 });
    }

    if (!['complete_all', 'cancel_all'].includes(action)) {
      return NextResponse.json({ error: 'action must be complete_all or cancel_all' }, { status: 400 });
    }

    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const newStatus = action === 'complete_all' ? 'completed' : 'cancelled';

    const rows = await sql`
      UPDATE appointments
      SET status = ${newStatus},
          updated_at = NOW()
      WHERE clinic_id = ${tenant.clinicId}
        AND date = ${date}::date
        AND status = 'confirmed'
      RETURNING id, patient_name
    `;

    logger.info('BULK_ACTION', { date, action, count: rows.length });

    return NextResponse.json({
      success: true,
      count: rows.length,
      action,
      appointments: rows,
    });
  } catch (error) {
    logger.error('BULK_ACTION_ERROR', { error: error.message });
    return jsonError(error);
  }
}
