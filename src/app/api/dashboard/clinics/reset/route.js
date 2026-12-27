import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant, recordPlatformAudit } from '@/lib/tenant';
import { checkRateLimit, requireCsrf, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { invalidateCache } from '@/lib/dataCache';
import { logger } from '@/lib/logger';

// Ordered children-before-parents to respect foreign key constraints.
const CLINICAL_DATA_TABLES = [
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
];

export async function POST(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;

  try {
    const tenant = await getRequestTenant(req);
    if (!tenant.isSuperAdmin) {
      return NextResponse.json({ error: 'Super admin access required' }, { status: 403 });
    }

    const { clinicId } = await req.json();
    if (!clinicId) {
      return NextResponse.json({ error: 'clinicId is required' }, { status: 400 });
    }

    await runMigrations();
    const sql = getSql();

    const existing = await sql`SELECT id, name FROM clinics WHERE id = ${clinicId}`;
    if (!existing[0]) {
      return NextResponse.json({ error: 'Clinic not found' }, { status: 404 });
    }

    const clearedCounts = {};
    await sql.begin(async tx => {
      const revRes = await tx.unsafe(
        `DELETE FROM patient_reviews
         WHERE appointment_id IN (SELECT id FROM appointments WHERE clinic_id = $1)
            OR patient_id IN (SELECT id FROM patients WHERE clinic_id = $1)`,
        [clinicId]
      );
      clearedCounts.patient_reviews = revRes?.count ?? 0;

      for (const tbl of CLINICAL_DATA_TABLES) {
        const res = await tx.unsafe(`DELETE FROM ${tbl} WHERE clinic_id = $1`, [clinicId]);
        clearedCounts[tbl] = res?.count ?? 0;
      }
    });

    await recordPlatformAudit(sql, {
      action: 'CLINIC_DATA_RESET',
      clinicId,
      clinicName: existing[0].name,
      details: { clearedCounts },
    });

    invalidateCache(`clinic_me:${clinicId}`);
    return NextResponse.json({
      ok: true,
      clinic: sanitizeResponse(existing[0]),
      clearedCounts,
    });
  } catch (error) {
    logger.error('CLINIC_RESET_ERROR', { error: error.message });
    return jsonError(error);
  }
}
