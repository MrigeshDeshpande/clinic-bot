import { NextResponse } from 'next/server';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { checkRateLimit, requirePermission, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { getClinicDateStr } from '@/lib/clinicTime';
import { ensureMyClinicTables } from '@/lib/myClinicDb';

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    const roleErr = await requirePermission(tenant, 'my_clinic');
    if (roleErr) return roleErr;
    const sql = await ensureMyClinicTables();
    const { searchParams } = new URL(req.url);
    const period = searchParams.get('period') || 'month'; // 'day' | 'month' | 'all'
    const dateParam = searchParams.get('date') || getClinicDateStr();
    const monthPrefix = dateParam.slice(0, 7); // YYYY-MM

    const [billingRows, periodBillingRows, collections, expenses, inventory] = await Promise.all([
      sql`
        SELECT
          COALESCE(SUM(COALESCE(paid_amount, 0)), 0)::bigint AS collected,
          COALESCE(SUM(CASE WHEN status = 'completed' THEN GREATEST(0, COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0) - COALESCE(paid_amount, 0)) ELSE 0 END), 0)::bigint AS remaining
        FROM appointments
        WHERE clinic_id = ${tenant.clinicId} AND status IN ('completed', 'confirmed')
      `.catch(() => [{ collected: 0, remaining: 0 }]),

      period === 'day'
        ? sql`
            SELECT
              COALESCE(SUM(COALESCE(paid_amount, 0)), 0)::bigint AS collected,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN GREATEST(0, COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0) - COALESCE(paid_amount, 0)) ELSE 0 END), 0)::bigint AS remaining
            FROM appointments
            WHERE clinic_id = ${tenant.clinicId} AND status IN ('completed', 'confirmed') AND date = ${dateParam}::date
          `.catch(() => [{ collected: 0, remaining: 0 }])
        : period === 'month'
          ? sql`
              SELECT
                COALESCE(SUM(COALESCE(paid_amount, 0)), 0)::bigint AS collected,
                COALESCE(SUM(CASE WHEN status = 'completed' THEN GREATEST(0, COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0) - COALESCE(paid_amount, 0)) ELSE 0 END), 0)::bigint AS remaining
              FROM appointments
              WHERE clinic_id = ${tenant.clinicId} AND status IN ('completed', 'confirmed') AND TO_CHAR(date, 'YYYY-MM') = ${monthPrefix}
            `.catch(() => [{ collected: 0, remaining: 0 }])
          : Promise.resolve(null),

      period === 'day'
        ? sql`
            SELECT id, patient_id, patient_name, date, treatment,
                   (COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0))::bigint AS total_fee,
                   COALESCE(paid_amount, 0)::bigint AS paid_amount,
                   GREATEST(0, COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0) - COALESCE(paid_amount, 0))::bigint AS balance_due,
                   payment_method, payment_status
            FROM appointments
            WHERE clinic_id = ${tenant.clinicId}
              AND status IN ('completed', 'confirmed')
              AND COALESCE(paid_amount, 0) > 0
              AND date = ${dateParam}::date
            ORDER BY date DESC, updated_at DESC
            LIMIT 100
          `.catch(() => [])
        : period === 'month'
          ? sql`
              SELECT id, patient_id, patient_name, date, treatment,
                     (COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0))::bigint AS total_fee,
                     COALESCE(paid_amount, 0)::bigint AS paid_amount,
                     GREATEST(0, COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0) - COALESCE(paid_amount, 0))::bigint AS balance_due,
                     payment_method, payment_status
              FROM appointments
              WHERE clinic_id = ${tenant.clinicId}
                AND status IN ('completed', 'confirmed')
                AND COALESCE(paid_amount, 0) > 0
                AND TO_CHAR(date, 'YYYY-MM') = ${monthPrefix}
              ORDER BY date DESC, updated_at DESC
              LIMIT 100
            `.catch(() => [])
          : sql`
              SELECT id, patient_id, patient_name, date, treatment,
                     (COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0))::bigint AS total_fee,
                     COALESCE(paid_amount, 0)::bigint AS paid_amount,
                     GREATEST(0, COALESCE(consultation_fee, 0) + COALESCE(treatment_charges, 0) + COALESCE(medicine_charges, 0) - COALESCE(paid_amount, 0))::bigint AS balance_due,
                     payment_method, payment_status
              FROM appointments
              WHERE clinic_id = ${tenant.clinicId}
                AND status IN ('completed', 'confirmed')
                AND COALESCE(paid_amount, 0) > 0
              ORDER BY date DESC, updated_at DESC
              LIMIT 100
            `.catch(() => []),

      period === 'day'
        ? sql`
            SELECT * FROM clinic_expenses
            WHERE clinic_id = ${tenant.clinicId} AND expense_date = ${dateParam}::date
            ORDER BY expense_date DESC, created_at DESC
          `.catch(() => [])
        : period === 'month'
          ? sql`
              SELECT * FROM clinic_expenses
              WHERE clinic_id = ${tenant.clinicId} AND TO_CHAR(expense_date, 'YYYY-MM') = ${monthPrefix}
              ORDER BY expense_date DESC, created_at DESC
            `.catch(() => [])
          : sql`
              SELECT * FROM clinic_expenses
              WHERE clinic_id = ${tenant.clinicId}
              ORDER BY expense_date DESC, created_at DESC
              LIMIT 200
            `.catch(() => []),

      sql`
        SELECT * FROM clinic_inventory
        WHERE clinic_id = ${tenant.clinicId}
        ORDER BY (quantity <= min_stock) DESC, name ASC
      `.catch(() => []),
    ]);

    const allBilling = billingRows?.[0] || { collected: 0, remaining: 0 };
    const periodBilling = periodBillingRows?.[0] || allBilling;

    const totalExpenses = (expenses || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const periodCollected = Number(periodBilling.collected || 0);

    return NextResponse.json({
      period,
      date: dateParam,
      summary: {
        allCollected: Number(allBilling.collected || 0),
        allRemaining: Number(allBilling.remaining || 0),
        collected: periodCollected,
        remaining: Number(periodBilling.remaining || 0),
        expenses: totalExpenses,
        netCashflow: periodCollected - totalExpenses,
      },
      collections: sanitizeResponse(collections || []),
      expenses: sanitizeResponse(expenses || []),
      inventory: sanitizeResponse(inventory || []),
    });
  } catch (error) {
    logger.error('MY_CLINIC_GET_ERROR', { error: error.message });
    return jsonError(error);
  }
}
