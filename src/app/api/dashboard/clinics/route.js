import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant, hashPassword, DEFAULT_CLINIC_ID, recordPlatformAudit } from '@/lib/tenant';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { invalidateCache } from '@/lib/dataCache';
import { logger } from '@/lib/logger';

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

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
    const clinics = await sql`
      SELECT
        c.*,
        (SELECT COUNT(*)::int FROM clinic_users u WHERE u.clinic_id = c.id) AS user_count,
        (SELECT COUNT(*)::int FROM patients p WHERE p.clinic_id = c.id) AS patient_count,
        (SELECT COUNT(*)::int FROM appointments a WHERE a.clinic_id = c.id) AS appointment_count
      FROM clinics c
      ORDER BY c.created_at ASC
    `;
    return NextResponse.json({ clinics: sanitizeResponse(clinics) });
  } catch (error) {
    logger.error('CLINICS_LIST_ERROR', { error: error.message });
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
    await runMigrations();
    const sql = getSql();
    const body = await req.json();
    const {
      name,
      subtitle,
      slug,
      phone,
      email,
      address,
      upiId,
      whatsappPhoneNumberId,
      whatsappAccessToken,
      adminName,
      adminEmail,
      adminPassword,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Clinic name is required' }, { status: 400 });
    }
    if (!adminEmail || !adminEmail.trim() || !adminPassword || adminPassword.length < 6) {
      return NextResponse.json({ error: 'Admin email and password (min 6 chars) are required' }, { status: 400 });
    }

    const cleanSlug = slugify(slug || name);
    if (!cleanSlug) {
      return NextResponse.json({ error: 'Valid clinic slug is required' }, { status: 400 });
    }

    const passwordHash = hashPassword(adminPassword);

    const created = await sql.begin(async (tx) => {
      const [clinic] = await tx`
        INSERT INTO clinics (
          slug, name, subtitle, phone, email, address, upi_id,
          whatsapp_phone_number_id, whatsapp_access_token
        )
        VALUES (
          ${cleanSlug},
          ${name.trim()},
          ${(subtitle || '').trim()},
          ${phone || null},
          ${email || null},
          ${address || null},
          ${upiId || null},
          ${whatsappPhoneNumberId ? whatsappPhoneNumberId.trim() : null},
          ${whatsappAccessToken ? whatsappAccessToken.trim() : null}
        )
        RETURNING id, slug, name, subtitle, phone, email, address, upi_id, whatsapp_phone_number_id, logo_url, is_active, created_at
      `;

      const [user] = await tx`
        INSERT INTO clinic_users (clinic_id, email, name, role, password_hash)
        VALUES (
          ${clinic.id},
          ${adminEmail.trim().toLowerCase()},
          ${(adminName || name).trim()},
          'admin',
          ${passwordHash}
        )
        RETURNING id, email, name, role
      `;

      return { clinic, user };
    });

    await recordPlatformAudit(sql, {
      action: 'CLINIC_CREATED',
      clinicId: created.clinic.id,
      clinicName: created.clinic.name,
      details: { slug: created.clinic.slug, adminEmail: created.user.email },
    });

    return NextResponse.json(sanitizeResponse(created), { status: 201 });
  } catch (error) {
    logger.error('CLINIC_ONBOARD_ERROR', { error: error.message });
    if (error.message?.includes('duplicate key') || error.code === '23505') {
      return NextResponse.json({ error: 'Clinic slug, WhatsApp Phone Number ID, or admin email already exists.' }, { status: 409 });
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
    await runMigrations();
    const sql = getSql();
    const body = await req.json();
    const {
      id, isActive, name, subtitle, whatsappPhoneNumberId, upiId,
      plan, subscriptionStatus, monthlyPrice, trialEndsAt, maxUsers, features,
      billingLocked, amountDue, paymentNotice, email, phone,
    } = body;
    if (!id) {
      return NextResponse.json({ error: 'Clinic id is required' }, { status: 400 });
    }

    const rows = await sql`
      UPDATE clinics
      SET
        is_active = COALESCE(${typeof isActive === 'boolean' ? isActive : null}, is_active),
        name = COALESCE(${name !== undefined ? name.trim() : null}, name),
        subtitle = COALESCE(${subtitle !== undefined ? subtitle.trim() : null}, subtitle),
        plan = COALESCE(${plan !== undefined ? plan.trim() : null}, plan),
        subscription_status = COALESCE(${subscriptionStatus !== undefined ? subscriptionStatus.trim() : null}, subscription_status),
        monthly_price = COALESCE(${typeof monthlyPrice === 'number' ? monthlyPrice : null}, monthly_price),
        trial_ends_at = COALESCE(${trialEndsAt !== undefined ? (trialEndsAt || null) : null}, trial_ends_at),
        max_users = COALESCE(${typeof maxUsers === 'number' ? maxUsers : null}, max_users),
        features = COALESCE(${features !== undefined ? JSON.stringify(features) : null}::jsonb, features),
        billing_locked = COALESCE(${typeof billingLocked === 'boolean' ? billingLocked : null}, billing_locked),
        amount_due = COALESCE(${typeof amountDue === 'number' ? amountDue : null}, amount_due),
        payment_notice = COALESCE(${paymentNotice !== undefined ? (paymentNotice || null) : null}, payment_notice),
        email = COALESCE(${email !== undefined ? (email.trim() || null) : null}, email),
        phone = COALESCE(${phone !== undefined ? (phone.trim() || null) : null}, phone),
        whatsapp_phone_number_id = COALESCE(${whatsappPhoneNumberId !== undefined ? (whatsappPhoneNumberId || null) : null}, whatsapp_phone_number_id),
        upi_id = COALESCE(${upiId !== undefined ? (upiId || null) : null}, upi_id),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, slug, name, subtitle, phone, email, whatsapp_phone_number_id, upi_id,
                plan, subscription_status, monthly_price, trial_ends_at, max_users, features,
                billing_locked, amount_due, payment_notice, is_active
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Clinic not found' }, { status: 404 });
    }

    await recordPlatformAudit(sql, {
      action: typeof billingLocked === 'boolean' ? (billingLocked ? 'BILLING_SCREEN_LOCKED' : 'BILLING_SCREEN_UNLOCKED') : 'CLINIC_UPDATED',
      clinicId: rows[0].id,
      clinicName: rows[0].name,
      details: { isActive, plan, subscriptionStatus, monthlyPrice, billingLocked, amountDue },
    });

    invalidateCache(`clinic_me:${rows[0].id}`);
    return NextResponse.json({ clinic: sanitizeResponse(rows[0]) });
  } catch (error) {
    logger.error('CLINIC_UPDATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}

const TENANT_TABLES = [
  'patient_timeline_events',
  'treatment_plans',
  'media_assets',
  'lab_cases',
  'appointments',
  'messages',
  'sessions',
  'patients',
  'clinic_expenses',
  'clinic_inventory',
  'blocked_dates',
  'settings',
];

export async function DELETE(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Clinic id is required' }, { status: 400 });
    }

    await runMigrations();
    const sql = getSql();
    const deleted = await sql.begin(async tx => {
      await tx.unsafe(
        `DELETE FROM patient_reviews
         WHERE appointment_id IN (SELECT id FROM appointments WHERE clinic_id = $1)
            OR patient_id IN (SELECT id FROM patients WHERE clinic_id = $1)`,
        [id]
      );
      for (const tbl of TENANT_TABLES) {
        await tx.unsafe(`DELETE FROM ${tbl} WHERE clinic_id = $1`, [id]);
      }
      return tx`DELETE FROM clinics WHERE id = ${id} RETURNING id, name`;
    });

    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Clinic not found' }, { status: 404 });
    }

    await recordPlatformAudit(sql, {
      action: 'CLINIC_DELETED',
      clinicName: deleted[0].name,
      details: { deletedClinicId: deleted[0].id },
    });

    invalidateCache(`clinic_me:${id}`);
    return NextResponse.json({ ok: true, deleted: sanitizeResponse(deleted[0]) });
  } catch (error) {
    logger.error('CLINIC_DELETE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
