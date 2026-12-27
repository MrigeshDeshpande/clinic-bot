import { NextResponse } from 'next/server';
import { ensureMyClinicTables } from '@/lib/myClinicDb';
import { getRequestTenant } from '@/lib/tenant';
import { logger } from '@/lib/logger';
import { requireCsrf, checkRateLimit, checkBodySize, requirePermission, jsonError, sanitizeResponse } from '@/lib/apiAuth';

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
    const { name, category, quantity, unit, min_stock, unit_cost, supplier } = body;

    if (!name?.trim() || !category?.trim()) {
      return NextResponse.json({ error: 'Item name and category are required' }, { status: 400 });
    }

    const [item] = await sql`
      INSERT INTO clinic_inventory (clinic_id, name, category, quantity, unit, min_stock, unit_cost, supplier)
      VALUES (
        ${tenant.clinicId},
        ${name.trim()},
        ${category.trim()},
        ${Math.max(0, parseInt(quantity || 0, 10) || 0)},
        ${unit?.trim() || 'pcs'},
        ${Math.max(0, parseInt(min_stock ?? 5, 10) || 0)},
        ${Math.max(0, Number(unit_cost || 0) || 0)},
        ${supplier?.trim() || null}
      )
      RETURNING *
    `;

    return NextResponse.json({ item: sanitizeResponse(item) }, { status: 201 });
  } catch (error) {
    logger.error('CLINIC_INVENTORY_CREATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function PATCH(req) {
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
    const { id, delta, quantity, min_stock, unit_cost } = body;

    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    let item;
    if (delta !== undefined) {
      const d = parseInt(delta, 10) || 0;
      const rows = await sql`
        UPDATE clinic_inventory
        SET quantity = GREATEST(0, quantity + ${d}),
            updated_at = NOW()
        WHERE id = ${id} AND clinic_id = ${tenant.clinicId}
        RETURNING *
      `;
      item = rows[0];
    } else {
      const rows = await sql`
        UPDATE clinic_inventory
        SET quantity = COALESCE(${quantity !== undefined ? Math.max(0, parseInt(quantity, 10) || 0) : null}, quantity),
            min_stock = COALESCE(${min_stock !== undefined ? Math.max(0, parseInt(min_stock, 10) || 0) : null}, min_stock),
            unit_cost = COALESCE(${unit_cost !== undefined ? Math.max(0, Number(unit_cost) || 0) : null}, unit_cost),
            updated_at = NOW()
        WHERE id = ${id} AND clinic_id = ${tenant.clinicId}
        RETURNING *
      `;
      item = rows[0];
    }

    if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    return NextResponse.json({ item: sanitizeResponse(item) });
  } catch (error) {
    logger.error('CLINIC_INVENTORY_UPDATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function DELETE(req) {
  const csrfErr = requireCsrf(req);
  if (csrfErr) return csrfErr;
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const sql = await ensureMyClinicTables();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    await sql`DELETE FROM clinic_inventory WHERE id = ${id}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('CLINIC_INVENTORY_DELETE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
