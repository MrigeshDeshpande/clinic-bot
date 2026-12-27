import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { sign } from '@/lib/auth';
import { getRequestTenant, recordPlatformAudit } from '@/lib/tenant';
import { checkRateLimit, jsonError } from '@/lib/apiAuth';

export async function POST(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const { clinicId, exitToPlatform } = await req.json();
    if (exitToPlatform) {
      await recordPlatformAudit(sql, {
      action: 'CLINIC_ENTERED',
      clinicId: clinic.id,
      clinicName: clinic.name,
    });

    const token = await sign({
        role: 'admin',
        clinicId: tenant.clinicId,
        clinicSlug: tenant.clinicSlug,
        userId: tenant.userId || null,
        isSuperAdmin: true,
        platformMode: true,
      });
      const res = NextResponse.json({ ok: true, platformMode: true });
      res.cookies.set('dashboard_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 12,
      });
      return res;
    }

    if (!clinicId) {
      return NextResponse.json({ error: 'clinicId is required' }, { status: 400 });
    }

    await runMigrations();
    const sql = getSql();
    const rows = await sql`
      SELECT id, slug, name, is_active FROM clinics WHERE id = ${clinicId} LIMIT 1
    `;
    const clinic = rows[0];
    if (!clinic) {
      return NextResponse.json({ error: 'Clinic not found' }, { status: 404 });
    }

    await recordPlatformAudit(sql, {
      action: 'CLINIC_ENTERED',
      clinicId: clinic.id,
      clinicName: clinic.name,
    });

    const token = await sign({
      role: 'admin',
      clinicId: clinic.id,
      clinicSlug: clinic.slug,
      userId: tenant.userId || null,
      isSuperAdmin: true,
      platformMode: false,
    });

    const res = NextResponse.json({ ok: true, clinic });
    res.cookies.set('dashboard_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch (error) {
    return jsonError(error);
  }
}
