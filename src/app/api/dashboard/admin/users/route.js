import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant, hashPassword, recordPlatformAudit } from '@/lib/tenant';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';

const ALLOWED_ROLES = new Set(['admin', 'doctor', 'reception', 'super_admin']);

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const clinicId = searchParams.get('clinicId') || '';

    await runMigrations();
    const sql = getSql();
    const pattern = `%${q}%`;

    const [users, rbacRows] = await Promise.all([
      sql`
        SELECT
          u.id, u.clinic_id, u.email, u.name, u.role, u.roles, u.is_active, u.created_at,
          c.name AS clinic_name, c.slug AS clinic_slug
        FROM clinic_users u
        JOIN clinics c ON c.id = u.clinic_id
        WHERE (${q === ''} OR u.name ILIKE ${pattern} OR u.email ILIKE ${pattern} OR c.name ILIKE ${pattern})
          AND (${clinicId === ''} OR u.clinic_id::text = ${clinicId})
        ORDER BY u.created_at DESC
      `,
      sql`SELECT clinic_id, value FROM settings WHERE key = 'rbac'`.catch(() => []),
    ]);

    const clinicRoles = {};
    for (const row of rbacRows) {
      let val = row.value;
      if (typeof val === 'string') {
        try { val = JSON.parse(val); } catch { val = {}; }
      }
      if (val?.roles && typeof val.roles === 'object') {
        clinicRoles[row.clinic_id] = Object.entries(val.roles).map(([k, v]) => ({
          key: k,
          label: v?.label || k,
        }));
      }
    }

    return NextResponse.json({ users: sanitizeResponse(users), clinicRoles });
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
    const { clinicId, name, email, role, roles, password } = await req.json();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!clinicId || !name?.trim() || !cleanEmail || !password || String(password).length < 6) {
      return NextResponse.json(
        { error: 'Clinic, name, valid email, and password (min 6 chars) are required' },
        { status: 400 }
      );
    }
    const inputRoles = Array.isArray(roles) && roles.length > 0 ? roles : [role || 'admin'];
    const safeRoles = Array.from(new Set(inputRoles.filter(r => typeof r === 'string' && r.trim())));
    if (safeRoles.length === 0) safeRoles.push('admin');
    const primaryRole = safeRoles.includes('admin') ? 'admin' : safeRoles[0];

    await runMigrations();
    const sql = getSql();
    const clinicRows = await sql`SELECT id, name FROM clinics WHERE id = ${clinicId} LIMIT 1`;
    if (!clinicRows[0]) {
      return NextResponse.json({ error: 'Clinic not found' }, { status: 404 });
    }

    const passwordHash = hashPassword(password);
    const created = await sql`
      INSERT INTO clinic_users (clinic_id, email, name, role, roles, password_hash)
      VALUES (${clinicId}, ${cleanEmail}, ${name.trim()}, ${primaryRole}, ${safeRoles}, ${passwordHash})
      RETURNING id, clinic_id, email, name, role, roles, is_active, created_at
    `;

    await recordPlatformAudit(sql, {
      action: 'USER_CREATED',
      clinicId,
      clinicName: clinicRows[0].name,
      details: { email: cleanEmail, roles: safeRoles },
    });

    return NextResponse.json({ user: sanitizeResponse(created[0]) }, { status: 201 });
  } catch (error) {
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'A user with this email already exists' }, { status: 409 });
    }
    return jsonError(error);
  }
}

export async function PATCH(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const { id, role, roles, is_active, password } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'User id is required' }, { status: 400 });
    }
    if (password && String(password).length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }
    const inputRoles = Array.isArray(roles) && roles.length > 0 ? roles : (role ? [role] : null);
    const safeRoles = inputRoles ? Array.from(new Set(inputRoles.filter(r => typeof r === 'string' && r.trim()))) : null;
    const primaryRole = safeRoles && safeRoles.length > 0 ? (safeRoles.includes('admin') ? 'admin' : safeRoles[0]) : null;
    const newHash = password ? hashPassword(password) : null;

    await runMigrations();
    const sql = getSql();
    const updated = await sql`
      UPDATE clinic_users
      SET
        role = COALESCE(${primaryRole}, role),
        roles = COALESCE(${safeRoles && safeRoles.length > 0 ? safeRoles : null}, roles),
        is_active = COALESCE(${typeof is_active === 'boolean' ? is_active : null}, is_active),
        password_hash = COALESCE(${newHash}, password_hash)
      WHERE id = ${id}
      RETURNING id, clinic_id, email, name, role, roles, is_active, created_at
    `;

    if (!updated[0]) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    await recordPlatformAudit(sql, {
      action: newHash ? 'USER_PASSWORD_RESET' : 'USER_UPDATED',
      clinicId: updated[0].clinic_id,
      details: { userId: updated[0].id, email: updated[0].email, role: updated[0].role, is_active: updated[0].is_active },
    });

    return NextResponse.json({ user: sanitizeResponse(updated[0]) });
  } catch (error) {
    return jsonError(error);
  }
}
