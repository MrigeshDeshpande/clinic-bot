import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const actionFilter = searchParams.get('action') || '';
    const clinicFilter = searchParams.get('clinicId') || '';

    await runMigrations();
    const sql = getSql();

    const [logs, clinics] = await Promise.all([
      sql`
        SELECT id, action, clinic_id, clinic_name, actor, details, created_at
        FROM platform_audit_logs
        WHERE (${actionFilter === ''} OR action = ${actionFilter})
          AND (${clinicFilter === ''} OR clinic_id::text = ${clinicFilter})
        ORDER BY created_at DESC
        LIMIT 150
      `,
      sql`
        SELECT id, slug, name, plan, subscription_status, monthly_price, trial_ends_at, max_users, features,
               billing_locked, amount_due, payment_notice, is_active, created_at
        FROM clinics
        ORDER BY created_at ASC
      `,
    ]);

    return NextResponse.json({
      logs: sanitizeResponse(logs),
      clinics: sanitizeResponse(clinics),
    });
  } catch (error) {
    return jsonError(error);
  }
}
