import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, checkBodySize, requirePermission, jsonError, sanitizeResponse } from '@/lib/apiAuth';

export async function GET(req) {
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const rows = await sql`
      SELECT date::text, reason, created_at
      FROM blocked_dates
      WHERE clinic_id = ${tenant.clinicId}
      ORDER BY date ASC
    `;
    return NextResponse.json({ blockedDates: sanitizeResponse(rows || []) });
  } catch (error) {
    logger.error('SCHEDULE_FETCH_ERROR', { error: error.message });
    return jsonError(error);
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
    const roleErr = await requirePermission(tenant, 'schedule');
    if (roleErr) return roleErr;
    const sql = getSql();
    const { date, reason } = await req.json();

    if (!date) {
      return NextResponse.json({ error: 'Date required' }, { status: 400 });
    }

    const rows = await sql`
      INSERT INTO blocked_dates (clinic_id, date, reason)
      VALUES (${tenant.clinicId}, ${date}, ${reason || null})
      ON CONFLICT (clinic_id, date) DO UPDATE SET reason = ${reason || null}
      RETURNING *
    `;

    return NextResponse.json({ blocked: rows[0] || null });
  } catch (error) {
    logger.error('SCHEDULE_BLOCK_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function DELETE(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const roleErr = await requirePermission(tenant, 'schedule');
    if (roleErr) return roleErr;
    const sql = getSql();
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');

    if (!date) {
      return NextResponse.json({ error: 'Date required' }, { status: 400 });
    }

    await sql`DELETE FROM blocked_dates WHERE clinic_id = ${tenant.clinicId} AND date = ${date}`;
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.error('SCHEDULE_UNBLOCK_ERROR', { error: error.message });
    return jsonError(error);
  }
}
