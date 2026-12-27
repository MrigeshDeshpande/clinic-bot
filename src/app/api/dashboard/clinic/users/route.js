import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant, hashPassword } from '@/lib/tenant';
import { getClinicRbac } from '@/app/api/dashboard/clinic/rbac/route';
import { checkRateLimit, requireCsrf, jsonError, sanitizeResponse } from '@/lib/apiAuth';

const BUILTIN_ROLES = new Set(['admin', 'doctor', 'reception']);

async function resolveAllowedRoles(clinicId, role, roles) {
  const input = Array.isArray(roles) && roles.length > 0 ? roles : (role ? [role] : []);
  if (input.length === 0) return [];
  const rbac = await getClinicRbac(clinicId);
  const valid = [];
  for (const r of input) {
    if ((BUILTIN_ROLES.has(r) || rbac.roles[r]) && !valid.includes(r)) {
      valid.push(r);
    }
  }
  return valid;
}

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    await runMigrations();
    const sql = getSql();
    const users = await sql`
      SELECT id, clinic_id, email, name, role, roles, is_active, created_at
      FROM clinic_users
      WHERE clinic_id = ${tenant.clinicId}
      ORDER BY created_at ASC
    `;
    return NextResponse.json({ users: sanitizeResponse(users) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin && !tenant.roles?.includes('admin') && tenant.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }
    const { name, email, role, roles, password } = await req.json();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!name?.trim() || !cleanEmail || !password || String(password).length < 6) {
      return NextResponse.json(
        { error: 'Name, valid email, and password (min 6 chars) are required' },
        { status: 400 }
      );
    }
    const resolvedRoles = await resolveAllowedRoles(tenant.clinicId, role, roles);
    const safeRoles = resolvedRoles.length > 0 ? resolvedRoles : ['doctor'];
    const primaryRole = safeRoles.includes('admin') ? 'admin' : safeRoles[0];
    await runMigrations();
    const sql = getSql();
    const passwordHash = hashPassword(password);
    const created = await sql`
      INSERT INTO clinic_users (clinic_id, email, name, role, roles, password_hash)
      VALUES (${tenant.clinicId}, ${cleanEmail}, ${name.trim()}, ${primaryRole}, ${safeRoles}, ${passwordHash})
      RETURNING id, clinic_id, email, name, role, roles, is_active, created_at
    `;
    return NextResponse.json({ user: sanitizeResponse(created[0]) }, { status: 201 });
  } catch (error) {
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'A user with this email already exists' }, { status: 409 });
    }
    return jsonError(error);
  }
}

export async function PATCH(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin && !tenant.roles?.includes('admin') && tenant.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }
    const { id, name, email, password, role, roles, is_active } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'User id is required' }, { status: 400 });
    }
    const cleanName = name !== undefined ? String(name).trim() : null;
    if (name !== undefined && !cleanName) {
      return NextResponse.json({ error: 'Name cannot be empty' }, { status: 400 });
    }
    const cleanEmail = email !== undefined ? String(email).trim().toLowerCase() : null;
    if (email !== undefined && !cleanEmail) {
      return NextResponse.json({ error: 'Valid email is required' }, { status: 400 });
    }
    let passwordHash = null;
    if (password !== undefined && password !== '') {
      if (String(password).length < 6) {
        return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
      }
      passwordHash = hashPassword(password);
    }
    const resolvedRoles = (role || roles) ? await resolveAllowedRoles(tenant.clinicId, role, roles) : null;
    const safeRoles = resolvedRoles && resolvedRoles.length > 0 ? resolvedRoles : null;
    const primaryRole = safeRoles ? (safeRoles.includes('admin') ? 'admin' : safeRoles[0]) : null;
    await runMigrations();
    const sql = getSql();
    const updated = await sql`
      UPDATE clinic_users
      SET
        name = COALESCE(${cleanName}, name),
        email = COALESCE(${cleanEmail}, email),
        password_hash = COALESCE(${passwordHash}, password_hash),
        role = COALESCE(${primaryRole}, role),
        roles = COALESCE(${safeRoles}, roles),
        is_active = COALESCE(${typeof is_active === 'boolean' ? is_active : null}, is_active)
      WHERE id = ${id} AND clinic_id = ${tenant.clinicId}
      RETURNING id, clinic_id, email, name, role, roles, is_active, created_at
    `;
    if (!updated[0]) {
      return NextResponse.json({ error: 'User not found in this clinic' }, { status: 404 });
    }
    return NextResponse.json({ user: sanitizeResponse(updated[0]) });
  } catch (error) {
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'A user with this email already exists' }, { status: 409 });
    }
    return jsonError(error);
  }
}
