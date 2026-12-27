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
    await runMigrations();
    const sql = getSql();

    const [totalsRows, clinicRows] = await Promise.all([
      sql`
        SELECT
          (SELECT COUNT(*)::int FROM clinics) AS total_clinics,
          (SELECT COUNT(*)::int FROM clinics WHERE is_active = TRUE) AS active_clinics,
          (SELECT COUNT(*)::int FROM clinics WHERE subscription_status = 'trial') AS trial_clinics,
          (SELECT COUNT(*)::int FROM clinics WHERE subscription_status = 'past_due') AS past_due_clinics,
          (SELECT COALESCE(SUM(monthly_price), 0)::int FROM clinics WHERE is_active = TRUE AND subscription_status = 'active') AS mrr,
          (SELECT COUNT(*)::int FROM clinics c WHERE c.whatsapp_phone_number_id IS NULL OR NOT EXISTS (SELECT 1 FROM clinic_users u WHERE u.clinic_id = c.id)) AS setup_incomplete
      `,
      sql`
        SELECT
          c.id, c.slug, c.name, c.plan, c.subscription_status, c.monthly_price, c.trial_ends_at,
          c.is_active, c.whatsapp_phone_number_id, c.upi_id, c.created_at,
          (SELECT COUNT(*)::int FROM clinic_users u WHERE u.clinic_id = c.id AND u.is_active = TRUE) AS active_users,
          (SELECT MAX(a.updated_at) FROM appointments a WHERE a.clinic_id = c.id) AS last_activity_at
        FROM clinics c
        ORDER BY c.created_at ASC
      `,
    ]);

    return NextResponse.json({
      totals: sanitizeResponse(totalsRows[0] || {}),
      clinics: sanitizeResponse(clinicRows),
    });
  } catch (error) {
    return jsonError(error);
  }
}
