import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { setAttentionStatus } from '@/services/attentionEngine';

export async function PATCH(req, { params }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { status } = body;
    if (!status || !['acknowledged', 'resolved', 'new'].includes(status)) {
      return NextResponse.json(
        { error: 'status must be "acknowledged", "resolved", or "new"' },
        { status: 400 }
      );
    }
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    if (!sql) return NextResponse.json({ error: 'Database not ready' }, { status: 503 });
    const owned = await sql`SELECT id FROM treatment_plans WHERE id = ${id} AND clinic_id = ${tenant.clinicId} LIMIT 1`;
    if (owned.length === 0) {
      return NextResponse.json({ error: 'Treatment plan not found' }, { status: 404 });
    }
    const plan = await setAttentionStatus(sql, id, status);
    return NextResponse.json({ plan });
  } catch (e) {
    const httpStatus = e.status || 500;
    return NextResponse.json({ error: e.message }, { status: httpStatus });
  }
}
