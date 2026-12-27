import crypto from 'crypto';
import { verify } from '@/lib/auth';
import { getSql, runMigrations } from '@/db/pool';

export const DEFAULT_CLINIC_ID = '00000000-0000-4000-8000-000000000001';
export const DEFAULT_CLINIC_SLUG = 'shri-balaji';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(String(password), salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export async function getRequestTenant(req) {
  const token = req?.cookies?.get('dashboard_token')?.value;
  if (!token) {
    return {
      clinicId: DEFAULT_CLINIC_ID,
      clinicSlug: DEFAULT_CLINIC_SLUG,
      userId: null,
      role: 'admin',
      roles: ['admin'],
      isSuperAdmin: false,
      platformMode: false,
    };
  }
  const payload = await verify(token);
  if (!payload) {
    return {
      clinicId: DEFAULT_CLINIC_ID,
      clinicSlug: DEFAULT_CLINIC_SLUG,
      userId: null,
      role: 'admin',
      roles: ['admin'],
      isSuperAdmin: false,
      platformMode: false,
    };
  }
  const role = payload.role || 'admin';
  const roles = Array.isArray(payload.roles) && payload.roles.length > 0 ? payload.roles : [role];
  return {
    clinicId: payload.clinicId || DEFAULT_CLINIC_ID,
    clinicSlug: payload.clinicSlug || DEFAULT_CLINIC_SLUG,
    userId: payload.userId || null,
    role,
    roles,
    isSuperAdmin: Boolean(payload.isSuperAdmin),
    platformMode: Boolean(payload.platformMode),
  };
}

export async function getClinicById(clinicId) {
  await runMigrations();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    SELECT id, slug, name, subtitle, phone, email, address, upi_id, whatsapp_phone_number_id, logo_url,
           plan, subscription_status, monthly_price, trial_ends_at, max_users, features,
           billing_locked, amount_due, payment_notice, is_active, created_at
    FROM clinics
    WHERE id = ${clinicId || DEFAULT_CLINIC_ID}
    LIMIT 1
  `;
  return rows[0] || null;
}

export async function getClinicByPhoneNumberId(phoneNumberId) {
  await runMigrations();
  const sql = getSql();
  if (!sql) return null;
  if (phoneNumberId) {
    const rows = await sql`
      SELECT id, slug, name, subtitle, phone, email, address, upi_id, whatsapp_phone_number_id, whatsapp_access_token, logo_url, billing_locked, features, is_active
      FROM clinics
      WHERE whatsapp_phone_number_id = ${phoneNumberId}
      LIMIT 1
    `;
    if (rows[0]) return rows[0];
  }
  const fallback = await sql`
    SELECT id, slug, name, subtitle, phone, email, address, upi_id, whatsapp_phone_number_id, whatsapp_access_token, logo_url, billing_locked, features, is_active
    FROM clinics
    WHERE id = ${DEFAULT_CLINIC_ID}
    LIMIT 1
  `;
  return fallback[0] || null;
}

export async function getClinicWhatsAppCreds(clinicId) {
  await runMigrations();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    SELECT id, name, whatsapp_phone_number_id, whatsapp_access_token
    FROM clinics
    WHERE id = ${clinicId || DEFAULT_CLINIC_ID}
    LIMIT 1
  `;
  return rows[0] || null;
}

export async function recordPlatformAudit(sql, { action, clinicId = null, clinicName = null, actor = 'super_admin', details = {} }) {
  try {
    if (!sql) return;
    await sql`
      INSERT INTO platform_audit_logs (action, clinic_id, clinic_name, actor, details)
      VALUES (${action}, ${clinicId}, ${clinicName}, ${actor}, ${JSON.stringify(details)})
    `;
  } catch {
    // Best-effort audit logging — never fail primary operations
  }
}
