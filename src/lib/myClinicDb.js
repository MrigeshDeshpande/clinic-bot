import { getSql } from '@/db/pool';

export async function ensureMyClinicTables() {
  const sql = getSql();
  if (!sql) return null;
  if (globalThis.__myClinicTablesReady) return sql;
  if (!globalThis.__myClinicTablesPromise) {
    globalThis.__myClinicTablesPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS clinic_expenses (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
          category TEXT NOT NULL,
          description TEXT,
          amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
          payment_mode TEXT DEFAULT 'cash',
          vendor TEXT,
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_clinic_expenses_date
          ON clinic_expenses(expense_date DESC)
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS clinic_inventory (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
          unit TEXT NOT NULL DEFAULT 'pcs',
          min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
          unit_cost NUMERIC(12,2) DEFAULT 0 CHECK (unit_cost >= 0),
          supplier TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_clinic_inventory_cat
          ON clinic_inventory(category, name)
      `;
      globalThis.__myClinicTablesReady = true;
    })().catch((err) => {
      globalThis.__myClinicTablesPromise = null;
      throw err;
    });
  }
  await globalThis.__myClinicTablesPromise;
  return sql;
}
