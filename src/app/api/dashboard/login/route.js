import { NextResponse } from 'next/server';
import { sign, generateCsrfToken, csrfCookieName } from '@/lib/auth';
import { LOGIN_LIMITER } from '@/lib/rateLimit';
import { getSql, runMigrations } from '@/db/pool';
import { DEFAULT_CLINIC_ID, DEFAULT_CLINIC_SLUG, verifyPassword } from '@/lib/tenant';

function setAuthCookies(res, token, csrfToken) {
  res.cookies.set('dashboard_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 12,
  });
  res.cookies.set(csrfCookieName(), csrfToken, {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 12,
  });
}

export async function POST(req) {
  const rateCheck = LOGIN_LIMITER(req);
  if (rateCheck.blocked) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, {
      status: 429,
      headers: { 'Retry-After': String(rateCheck.retryAfter) },
    });
  }
  try {
    const { email, password } = await req.json();
    const cleanEmail = (email || '').trim().toLowerCase();

    // 1. Clinic user login (email + password)
    if (cleanEmail) {
      await runMigrations();
      const sql = getSql();
      const users = await sql`
        SELECT
          u.id AS user_id,
          u.clinic_id,
          u.role,
          u.roles,
          u.password_hash,
          u.is_active AS user_active,
          c.slug AS clinic_slug,
          c.is_active AS clinic_active
        FROM clinic_users u
        JOIN clinics c ON c.id = u.clinic_id
        WHERE LOWER(u.email) = ${cleanEmail}
        LIMIT 1
      `;
      const user = users[0];
      if (!user || !user.user_active || !user.clinic_active || !verifyPassword(password, user.password_hash)) {
        return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
      }
      const userRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
      const isSuperAdmin = userRoles.includes('super_admin') || user.role === 'super_admin';
      const primaryRole = userRoles.includes('admin') ? 'admin' : user.role;
      const token = await sign({
        role: primaryRole,
        roles: userRoles,
        clinicId: user.clinic_id,
        clinicSlug: user.clinic_slug,
        userId: user.user_id,
        isSuperAdmin,
        platformMode: isSuperAdmin,
      });
      const csrfToken = generateCsrfToken();
      const res = NextResponse.json({
        ok: true,
        csrfToken,
        clinicSlug: user.clinic_slug,
        redirectTo: isSuperAdmin ? '/dashboard/onboarding' : '/dashboard',
      });
      setAuthCookies(res, token, csrfToken);
      return res;
    }

    // 2. Super-Admin password login (Platform Console)
    const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD || process.env.DASHBOARD_PASSWORD;
    if (password && superAdminPassword && password === superAdminPassword) {
      const token = await sign({
        role: 'admin',
        clinicId: DEFAULT_CLINIC_ID,
        clinicSlug: DEFAULT_CLINIC_SLUG,
        isSuperAdmin: true,
        platformMode: true,
      });
      const csrfToken = generateCsrfToken();
      const res = NextResponse.json({
        ok: true,
        csrfToken,
        clinicSlug: DEFAULT_CLINIC_SLUG,
        redirectTo: '/dashboard/admin/overview',
      });
      setAuthCookies(res, token, csrfToken);
      return res;
    }

    // 3. Legacy default-clinic password login (disabled once clinic_users exist for Shri Balaji)
    if (password && process.env.DASHBOARD_PASSWORD && password === process.env.DASHBOARD_PASSWORD) {
      await runMigrations();
      const sql = getSql();
      const userCheck = await sql`
        SELECT EXISTS (
          SELECT 1 FROM clinic_users WHERE clinic_id = ${DEFAULT_CLINIC_ID} AND is_active = TRUE
        ) AS has_users
      `;
      if (userCheck[0]?.has_users) {
        return NextResponse.json(
          { error: 'Please sign in with your clinic email and password' },
          { status: 401 }
        );
      }
      const token = await sign({
        role: 'admin',
        clinicId: DEFAULT_CLINIC_ID,
        clinicSlug: DEFAULT_CLINIC_SLUG,
        isSuperAdmin: false,
        platformMode: false,
      });
      const csrfToken = generateCsrfToken();
      const res = NextResponse.json({
        ok: true,
        csrfToken,
        clinicSlug: DEFAULT_CLINIC_SLUG,
        redirectTo: '/dashboard',
      });
      setAuthCookies(res, token, csrfToken);
      return res;
    }

    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
}
