import { NextResponse } from 'next/server';
import { ensureMyClinicTables } from '@/lib/myClinicDb';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, checkBodySize, requirePermission, jsonError, sanitizeResponse } from '@/lib/apiAuth';
import { getClinicDateStr } from '@/lib/clinicTime';

export async function POST(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  const sizeErr = checkBodySize(req);
  if (sizeErr) return sizeErr;
  try {
    const tenant = await getRequestTenant(req);
    const roleErr = await requirePermission(tenant, 'my_clinic');
    if (roleErr) return roleErr;
    const sql = await ensureMyClinicTables();
    const body = await req.json();
    const { expense_date, category, description, amount, payment_mode, vendor, notes } = body;

    if (!category || amount === undefined || Number(amount) < 0 || Number.isNaN(Number(amount))) {
      return NextResponse.json({ error: 'Valid category and non-negative amount are required' }, { status: 400 });
    }

    const dateVal = expense_date || getClinicDateStr();
    const [expense] = await sql`
      INSERT INTO clinic_expenses (clinic_id, expense_date, category, description, amount, payment_mode, vendor, notes)
      VALUES (
        ${tenant.clinicId},
        ${dateVal}::date,
        ${String(category).trim()},
        ${description?.trim() || null},
        ${Number(amount)},
        ${payment_mode || 'cash'},
        ${vendor?.trim() || null},
        ${notes?.trim() || null}
      )
      RETURNING *
    `;

    return NextResponse.json({ expense: sanitizeResponse(expense) }, { status: 201 });
  } catch (error) {
    logger.error('CLINIC_EXPENSE_CREATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function DELETE(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const tenant = await getRequestTenant(req);
    const roleErr = await requirePermission(tenant, 'my_clinic');
    if (roleErr) return roleErr;
    const sql = await ensureMyClinicTables();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    await sql`DELETE FROM clinic_expenses WHERE id = ${id} AND clinic_id = ${tenant.clinicId}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('CLINIC_EXPENSE_DELETE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
