import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { getAttentionSummary } from '@/services/attentionEngine';

// TODO: If dashboard is ever migrated to server components,
// remove this route and call attentionEngine directly from the page.
// The route exists only because dashboard/page.js is a 'use client'
// component that fetches data via fetchCached() — no server-side sql access.

export async function GET(req) {
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const attention = await getAttentionSummary(sql, tenant.clinicId);
    return NextResponse.json(attention);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
