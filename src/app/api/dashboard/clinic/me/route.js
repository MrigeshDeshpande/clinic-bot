import { NextResponse } from 'next/server';
import { getRequestTenant, getClinicById } from '@/lib/tenant';
import { getClinicRbac } from '@/app/api/dashboard/clinic/rbac/route';
import { getSql, runMigrations } from '@/db/pool';
import { checkRateLimit, requireCsrf, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { getCached, setCache, invalidateCache } from '@/lib/dataCache';

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    const cacheKey = `clinic_me:${tenant.clinicId}`;
    let clinic = getCached(cacheKey, 30_000);
    if (!clinic) {
      clinic = sanitizeResponse(await getClinicById(tenant.clinicId));
      if (clinic) setCache(cacheKey, clinic, 30_000);
    }
    const rbac = await getClinicRbac(tenant.clinicId);
    return NextResponse.json({
      clinic,
      rbac,
      tenant: {
        clinicId: tenant.clinicId,
        clinicSlug: tenant.clinicSlug,
        role: tenant.role,
        roles: tenant.roles,
        isSuperAdmin: tenant.isSuperAdmin,
        platformMode: tenant.platformMode,
      },
    });
  } catch (error) {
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
    if (!tenant.isSuperAdmin && tenant.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }
    await runMigrations();
    const sql = getSql();
    const body = await req.json();
    const { name, subtitle, phone, email, address, upi_id, logo_url, whatsapp_phone_number_id, whatsapp_access_token } = body;

    if (name !== undefined && !String(name).trim()) {
      return NextResponse.json({ error: 'Clinic name cannot be empty' }, { status: 400 });
    }

    const updated = await sql`
      UPDATE clinics
      SET
        name = COALESCE(${name !== undefined ? String(name).trim() : null}, name),
        subtitle = COALESCE(${subtitle !== undefined ? String(subtitle).trim() : null}, subtitle),
        phone = COALESCE(${phone !== undefined ? (String(phone).trim() || null) : null}, phone),
        email = COALESCE(${email !== undefined ? (String(email).trim() || null) : null}, email),
        address = COALESCE(${address !== undefined ? (String(address).trim() || null) : null}, address),
        upi_id = COALESCE(${upi_id !== undefined ? (String(upi_id).trim() || null) : null}, upi_id),
        logo_url = COALESCE(${logo_url !== undefined ? (String(logo_url).trim() || null) : null}, logo_url),
        whatsapp_phone_number_id = COALESCE(${whatsapp_phone_number_id !== undefined ? (String(whatsapp_phone_number_id).trim() || null) : null}, whatsapp_phone_number_id),
        whatsapp_access_token = COALESCE(${whatsapp_access_token ? String(whatsapp_access_token).trim() : null}, whatsapp_access_token),
        updated_at = NOW()
      WHERE id = ${tenant.clinicId}
      RETURNING id, slug, name, subtitle, phone, email, address, upi_id, whatsapp_phone_number_id, logo_url, is_active
    `;

    invalidateCache(`clinic_me:${tenant.clinicId}`);
    return NextResponse.json({ clinic: sanitizeResponse(updated[0] || null) });
  } catch (error) {
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'WhatsApp Phone Number ID is already linked to another clinic' }, { status: 409 });
    }
    return jsonError(error);
  }
}
