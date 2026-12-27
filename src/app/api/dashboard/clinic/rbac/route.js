import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { checkRateLimit, requireCsrf, requireRole, jsonError } from '@/lib/apiAuth';
import { getCached, setCache, invalidateCache } from '@/lib/dataCache';
import { normalizeRbac } from '@/lib/rbac';

export async function getClinicRbac(clinicId) {
  const cacheKey = `rbac:${clinicId}`;
  const cached = getCached(cacheKey, 30_000);
  if (cached) return cached;

  await runMigrations();
  const sql = getSql();
  const rows = await sql`
    SELECT value FROM settings WHERE clinic_id = ${clinicId} AND key = 'rbac' LIMIT 1
  `.catch(() => []);
  const rbac = normalizeRbac(rows[0]?.value);
  setCache(cacheKey, rbac, 30_000);
  return rbac;
}

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    const rbac = await getClinicRbac(tenant.clinicId);
    return NextResponse.json({ rbac });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    const roleErr = requireRole(tenant, ['admin']);
    if (roleErr) return roleErr;

    const body = await req.json();
    const rbac = normalizeRbac(body.rbac || body);

    await runMigrations();
    const sql = getSql();
    await sql`
      INSERT INTO settings (clinic_id, key, value, updated_at)
      VALUES (${tenant.clinicId}, 'rbac', ${JSON.stringify(rbac)}::jsonb, NOW())
      ON CONFLICT (clinic_id, key)
      DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
    `;
    invalidateCache(`rbac:${tenant.clinicId}`);
    return NextResponse.json({ ok: true, rbac });
  } catch (error) {
    return jsonError(error);
  }
}
