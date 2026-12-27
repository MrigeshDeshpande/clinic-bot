import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant, recordPlatformAudit, DEFAULT_CLINIC_ID } from '@/lib/tenant';
import { checkRateLimit, jsonError } from '@/lib/apiAuth';

const ALLOWED_CRONS = new Set([
  '/api/cron/reminders',
  '/api/cron/due-reminders',
  '/api/cron/follow-up-reminders',
  '/api/cron/evening-checkin',
  '/api/cron/feedback',
  '/api/cron/daily-summary',
]);

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const t0 = Date.now();
    await runMigrations();
    const sql = getSql();
    const [tablesRow, cronCfgRow] = await Promise.all([
      sql`SELECT COUNT(*)::int AS table_count FROM information_schema.tables WHERE table_schema = 'public'`,
      sql`SELECT value FROM settings WHERE clinic_id = ${DEFAULT_CLINIC_ID} AND key = 'cron_config' LIMIT 1`.catch(() => []),
    ]);
    return NextResponse.json({
      ok: true,
      dbLatencyMs: Date.now() - t0,
      tableCount: tablesRow[0]?.table_count || 0,
      cronConfig: cronCfgRow[0]?.value || {},
      hasCronSecret: Boolean(process.env.CRON_SECRET),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const body = await req.json();
    const sql = getSql();

    if (body.action === 'migrate') {
      const t0 = Date.now();
      await runMigrations({ force: true });
      await recordPlatformAudit(sql, { action: 'DB_MIGRATION_CHECK', details: { durationMs: Date.now() - t0 } });
      return NextResponse.json({ ok: true, durationMs: Date.now() - t0 });
    }

    if (body.action === 'toggle_cron') {
      const { path, enabled } = body;
      if (!ALLOWED_CRONS.has(path)) {
        return NextResponse.json({ error: 'Invalid cron path' }, { status: 400 });
      }
      const existing = await sql`SELECT value FROM settings WHERE clinic_id = ${DEFAULT_CLINIC_ID} AND key = 'cron_config' LIMIT 1`.catch(() => []);
      const cfg = { ...(existing[0]?.value || {}), [path]: { enabled: Boolean(enabled), updatedAt: new Date().toISOString() } };
      await sql`
        INSERT INTO settings (clinic_id, key, value, updated_at)
        VALUES (${DEFAULT_CLINIC_ID}, 'cron_config', ${JSON.stringify(cfg)}, NOW())
        ON CONFLICT (clinic_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;
      await recordPlatformAudit(sql, { action: 'CRON_TOGGLED', details: { path, enabled: Boolean(enabled) } });
      return NextResponse.json({ ok: true, cronConfig: cfg });
    }

    if (body.action === 'run_cron') {
      const { path } = body;
      if (!ALLOWED_CRONS.has(path)) {
        return NextResponse.json({ error: 'Invalid cron path' }, { status: 400 });
      }
      const origin = new URL(req.url).origin;
      const t0 = Date.now();
      const headers = {};
      if (process.env.CRON_SECRET) {
        headers.Authorization = `Bearer ${process.env.CRON_SECRET}`;
      }
      const res = await fetch(`${origin}${path}`, { headers });
      const data = await res.json().catch(() => ({}));
      const durationMs = Date.now() - t0;

      await recordPlatformAudit(sql, {
        action: 'CRON_TRIGGERED',
        details: { path, status: res.status, durationMs },
      });

      return NextResponse.json({ ok: res.ok, status: res.status, durationMs, result: data });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
