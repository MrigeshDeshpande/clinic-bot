import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { getClinicDateStr } from '@/lib/clinicTime';

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const today = getClinicDateStr();

    const [whatsappMessages, unpaidPatients, overdueFollowups] = await Promise.all([
      sql`
        SELECT m.id, m.wa_id, m.created_at,
               p.id AS patient_id, COALESCE(p.name, s.profile_name, m.wa_id) AS patient_name
        FROM messages m
        LEFT JOIN patients p ON p.clinic_id = m.clinic_id AND (p.wa_id = m.wa_id OR p.phone = m.wa_id OR p.phone = RIGHT(REGEXP_REPLACE(m.wa_id, '\D', '', 'g'), 10))
        LEFT JOIN sessions s ON m.session_id = s.id
        WHERE m.clinic_id = ${tenant.clinicId}
          AND m.role = 'user'
          AND m.created_at > NOW() - INTERVAL '7 days'
        ORDER BY m.created_at DESC
        LIMIT 100
      `.catch(() => []),
      sql`
        SELECT a.id, a.patient_id, a.patient_name, a.date,
               GREATEST(0, COALESCE(a.consultation_fee, 0) + COALESCE(a.treatment_charges, 0) + COALESCE(a.medicine_charges, 0) - COALESCE(a.paid_amount, 0)) AS balance_due
        FROM appointments a
        WHERE a.clinic_id = ${tenant.clinicId}
          AND a.status = 'completed'
          AND (COALESCE(a.consultation_fee, 0) + COALESCE(a.treatment_charges, 0) + COALESCE(a.medicine_charges, 0) - COALESCE(a.paid_amount, 0)) > 0
        ORDER BY a.updated_at DESC
        LIMIT 15
      `.catch(() => []),
      sql`
        SELECT a.id, a.patient_id, a.patient_name, a.follow_up_date
        FROM appointments a
        WHERE a.clinic_id = ${tenant.clinicId}
          AND a.follow_up_status = 'pending'
          AND a.follow_up_date <= ${today}::date
        ORDER BY a.follow_up_date ASC
        LIMIT 15
      `.catch(() => []),
    ]);

    return NextResponse.json({
      whatsappMessages: sanitizeResponse(whatsappMessages || []),
      unpaidPatients: sanitizeResponse(unpaidPatients || []),
      overdueFollowups: sanitizeResponse(overdueFollowups || []),
    });
  } catch (error) {
    logger.error('NOTIFICATIONS_FETCH_ERROR', { error: error.message });
    return jsonError(error);
  }
}
