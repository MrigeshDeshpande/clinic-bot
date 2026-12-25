'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import Link from 'next/link';
import {
  IndianRupee, Package, Receipt, FlaskConical, Plus, Trash2, AlertTriangle,
  Search, ArrowRight, X, Minus
} from 'lucide-react';
import { ToastContext } from '../layout';
import LabCasesPanel from '@/components/LabCasesPanel';

const EXPENSE_CATEGORIES = [
  'Prescription Printing & Stationery',
  'Dental Equipment & Instruments',
  'Medicines & Consumables',
  'Lab & Prosthetics Fees',
  'Running Cash / Petty Cash',
  'Electricity & Utilities',
  'Rent & Maintenance',
  'Staff Salary & Stipend',
  'Software, Phone & Internet',
  'Marketing & Miscellaneous',
];

const INVENTORY_CATEGORIES = [
  'Consumables',
  'Medicines',
  'Equipment & Instruments',
  'Stationery & Rx Pads',
  'Lab Materials',
  'Other',
];

const PAYMENT_MODES = ['cash', 'upi', 'card', 'bank'];

export default function MyClinicPage() {
  const { showToast } = useContext(ToastContext);
  const [activeTab, setActiveTab] = useState('cashflow'); // 'cashflow' | 'expenses' | 'inventory' | 'lab'
  const [labAlertCount, setLabAlertCount] = useState(0);
  const [period, setPeriod] = useState('month'); // 'day' | 'month' | 'all'
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    summary: { allCollected: 0, allRemaining: 0, collected: 0, remaining: 0, expenses: 0, netCashflow: 0 },
    collections: [],
    expenses: [],
    inventory: [],
  });

  // Expense Modal
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    expense_date: selectedDate,
    category: EXPENSE_CATEGORIES[0],
    description: '',
    amount: '',
    payment_mode: 'cash',
    vendor: '',
    notes: '',
  });

  // Inventory Modal & Filter
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [invSearch, setInvSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [itemForm, setItemForm] = useState({
    name: '',
    category: INVENTORY_CATEGORIES[0],
    quantity: '10',
    unit: 'pcs',
    min_stock: '5',
    unit_cost: '',
    supplier: '',
  });

  const fetchData = useCallback(async (signal) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard/my-clinic?period=${period}&date=${encodeURIComponent(selectedDate)}`, { signal });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        showToast('Failed to load clinic data', 'error');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showToast('Failed to load clinic data', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [period, selectedDate, showToast]);

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal);
    return () => controller.abort();
  }, [fetchData]);

  async function handleAddExpense(e) {
    e.preventDefault();
    if (!expenseForm.amount || Number(expenseForm.amount) < 0) return;
    setSavingExpense(true);
    try {
      const res = await fetch('/api/dashboard/my-clinic/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expenseForm),
      });
      if (res.ok) {
        showToast('Expense logged', 'success');
        setShowExpenseModal(false);
        setExpenseForm({
          expense_date: selectedDate,
          category: EXPENSE_CATEGORIES[0],
          description: '',
          amount: '',
          payment_mode: 'cash',
          vendor: '',
          notes: '',
        });
        fetchData();
      } else {
        const err = await res.json();
        showToast(err.error || 'Could not save expense', 'error');
      }
    } catch {
      showToast('Network error', 'error');
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(id) {
    try {
      const res = await fetch(`/api/dashboard/my-clinic/expenses?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Expense removed', 'success');
        fetchData();
      }
    } catch {
      showToast('Failed to delete expense', 'error');
    }
  }

  async function handleAddInventory(e) {
    e.preventDefault();
    if (!itemForm.name.trim()) return;
    setSavingItem(true);
    try {
      const res = await fetch('/api/dashboard/my-clinic/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(itemForm),
      });
      if (res.ok) {
        showToast('Inventory item added', 'success');
        setShowInventoryModal(false);
        setItemForm({
          name: '',
          category: INVENTORY_CATEGORIES[0],
          quantity: '10',
          unit: 'pcs',
          min_stock: '5',
          unit_cost: '',
          supplier: '',
        });
        fetchData();
      } else {
        const err = await res.json();
        showToast(err.error || 'Could not add item', 'error');
      }
    } catch {
      showToast('Network error', 'error');
    } finally {
      setSavingItem(false);
    }
  }

  async function adjustStock(id, delta) {
    try {
      const res = await fetch('/api/dashboard/my-clinic/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, delta }),
      });
      if (res.ok) {
        const { item } = await res.json();
        setData(prev => ({
          ...prev,
          inventory: prev.inventory.map(it => (it.id === id ? item : it)),
        }));
      }
    } catch {
      showToast('Failed to update stock', 'error');
    }
  }

  async function handleDeleteItem(id) {
    try {
      const res = await fetch(`/api/dashboard/my-clinic/inventory?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Item deleted', 'success');
        setData(prev => ({ ...prev, inventory: prev.inventory.filter(it => it.id !== id) }));
      }
    } catch {
      showToast('Failed to delete item', 'error');
    }
  }

  const lowStockCount = data.inventory.filter(i => Number(i.quantity) <= Number(i.min_stock)).length;
  const filteredInventory = data.inventory.filter(item => {
    if (lowStockOnly && Number(item.quantity) > Number(item.min_stock)) return false;
    if (invSearch.trim()) {
      const q = invSearch.toLowerCase();
      return (
        (item.name || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.supplier || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Group expenses by category for Cashflow breakdown
  const categoryTotals = data.expenses.reduce((acc, exp) => {
    acc[exp.category] = (acc[exp.category] || 0) + Number(exp.amount || 0);
    return acc;
  }, {});
  const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);

  return (
    <div className="animate-fade-in space-y-4 sm:space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-gray-200 dark:border-gray-800 pb-3.5 sm:pb-5">
        <div>
          <h1 className="text-base sm:text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">My Clinic</h1>
          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Collections, daily/monthly expenses &amp; inventory management
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => { setExpenseForm(f => ({ ...f, expense_date: selectedDate })); setShowExpenseModal(true); }}
            className="h-8 sm:h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 dark:bg-white dark:hover:bg-gray-100 text-white dark:text-gray-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Add Expense
          </button>
          <button
            type="button"
            onClick={() => setShowInventoryModal(true)}
            className="h-8 sm:h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Add Stock
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-1 grid grid-cols-2 lg:flex items-stretch lg:items-center gap-1">
        {[
          { id: 'cashflow', label: 'Cashflow', icon: IndianRupee },
          { id: 'expenses', label: 'Expenses', icon: Receipt, count: data.expenses.length },
          { id: 'inventory', label: 'Inventory', icon: Package, count: lowStockCount > 0 ? `${lowStockCount} low` : data.inventory.length },
          { id: 'lab', label: 'Lab & Crowns', icon: FlaskConical, count: labAlertCount > 0 ? `${labAlertCount} due` : undefined },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer min-w-0 ${
                isActive
                  ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                  (tab.id === 'inventory' && lowStockCount > 0) || (tab.id === 'lab' && labAlertCount > 0)
                    ? 'bg-red-500 text-white'
                    : isActive
                      ? 'bg-blue-500 text-white dark:bg-blue-600'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Period Filter Bar (for Cashflow & Expenses) */}
      {activeTab !== 'inventory' && activeTab !== 'lab' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-1 gap-1">
            {[
              { id: 'day', label: 'Daily' },
              { id: 'month', label: 'Monthly' },
              { id: 'all', label: 'All Time' },
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  period === p.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {period !== 'all' && (
            <input
              type={period === 'month' ? 'month' : 'date'}
              value={period === 'month' ? selectedDate.slice(0, 7) : selectedDate}
              onChange={e => {
                const v = e.target.value;
                setSelectedDate(period === 'month' ? `${v}-01` : v);
              }}
              className="h-9 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200"
            />
          )}
        </div>
      )}

      {/* ── TAB 1: CASHFLOW & COLLECTIONS ── */}
      {activeTab === 'cashflow' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3 sm:p-4">
              <p className="text-[11px] sm:text-xs font-medium text-gray-500 dark:text-gray-400">Collected ({period === 'day' ? 'Day' : period === 'month' ? 'Month' : 'All'})</p>
              <p className="text-base sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{data.summary.collected.toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] sm:text-[11px] text-gray-400 mt-1 truncate">All-time: ₹{data.summary.allCollected.toLocaleString('en-IN')}</p>
            </div>

            <Link
              href="/dashboard/due-reminders"
              className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3 sm:p-4 hover:border-amber-300 dark:hover:border-amber-700 transition-colors block"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] sm:text-xs font-medium text-gray-500 dark:text-gray-400">Remaining Dues</p>
                <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              </div>
              <p className="text-base sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                ₹{data.summary.allRemaining.toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] sm:text-[11px] text-blue-600 dark:text-blue-400 mt-1">Due Reminders →</p>
            </Link>

            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3 sm:p-4">
              <p className="text-[11px] sm:text-xs font-medium text-gray-500 dark:text-gray-400">Expenses ({period === 'day' ? 'Day' : period === 'month' ? 'Month' : 'All'})</p>
              <p className="text-base sm:text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                ₹{data.summary.expenses.toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] sm:text-[11px] text-gray-400 mt-1">{data.expenses.length} entries</p>
            </div>

            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3 sm:p-4">
              <p className="text-[11px] sm:text-xs font-medium text-gray-500 dark:text-gray-400">Net Cashflow</p>
              <p className={`text-base sm:text-2xl font-bold mt-1 ${data.summary.netCashflow >= 0 ? 'text-gray-900 dark:text-gray-100' : 'text-red-600 dark:text-red-400'}`}>
                ₹{data.summary.netCashflow.toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] sm:text-[11px] text-gray-400 mt-1 truncate">Collected − expenses</p>
            </div>
          </div>

          {/* Patient Collections + Expense Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3.5 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Patient Collections</h2>
                <span className="text-xs text-gray-400">{(data.collections || []).length} payments</span>
              </div>
              {(data.collections || []).length === 0 ? (
                <p className="text-xs text-gray-400 py-4">No patient payments recorded for this period.</p>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-72 overflow-y-auto pr-1">
                  {(data.collections || []).map(c => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {c.patient_id ? (
                            <Link href={`/dashboard/patients/${c.patient_id}`} className="text-xs font-semibold text-gray-900 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 truncate">
                              {c.patient_name || 'Patient'}
                            </Link>
                          ) : (
                            <span className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">{c.patient_name || 'Patient'}</span>
                          )}
                          {c.payment_method && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium uppercase bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                              {c.payment_method}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                          {String(c.date).slice(0, 10)}{c.treatment ? ` · ${c.treatment}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          +₹{Number(c.paid_amount).toLocaleString('en-IN')}
                        </p>
                        {Number(c.balance_due) > 0 && (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400">
                            ₹{Number(c.balance_due).toLocaleString('en-IN')} due
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3.5 sm:p-5">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Expense Breakdown</h2>
              {sortedCategories.length === 0 ? (
                <p className="text-xs text-gray-400 py-4">No expenses logged for this period.</p>
              ) : (
                <div className="space-y-2.5">
                  {sortedCategories.map(([cat, amt]) => {
                    const pct = data.summary.expenses > 0 ? Math.round((amt / data.summary.expenses) * 100) : 0;
                    return (
                      <div key={cat}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-gray-700 dark:text-gray-300">{cat}</span>
                          <span className="font-semibold text-gray-900 dark:text-gray-100">
                            ₹{amt.toLocaleString('en-IN')} <span className="text-gray-400 font-normal">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                          <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: EXPENSES LOG ── */}
      {activeTab === 'expenses' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-400">Loading expenses...</div>
          ) : data.expenses.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">No expenses logged for this period</p>
              <button
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="mt-3 h-8 px-3 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                + Log First Expense
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {data.expenses.map(exp => (
                <div key={exp.id} className="px-3.5 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{exp.category}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium uppercase bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                        {exp.payment_mode || 'cash'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                      {String(exp.expense_date).slice(0, 10)}
                      {exp.description ? ` · ${exp.description}` : ''}
                      {exp.vendor ? ` · ${exp.vendor}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-bold text-red-600 dark:text-red-400">
                      -₹{Number(exp.amount).toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteExpense(exp.id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                      title="Delete expense"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: INVENTORY MANAGEMENT ── */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={invSearch}
                onChange={e => setInvSearch(e.target.value)}
                placeholder="Search equipment, medicines, consumables, suppliers..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg text-gray-900 dark:text-gray-100"
              />
            </div>
            <button
              type="button"
              onClick={() => setLowStockOnly(v => !v)}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                lowStockOnly
                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
              Low Stock ({lowStockCount})
            </button>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
            {filteredInventory.length === 0 ? (
              <div className="p-10 text-center">
                <Package className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">No inventory items found</p>
                <button
                  type="button"
                  onClick={() => setShowInventoryModal(true)}
                  className="mt-3 h-8 px-3 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  + Add Stock Item
                </button>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {filteredInventory.map(item => {
                  const isLow = Number(item.quantity) <= Number(item.min_stock);
                  return (
                    <div key={item.id} className="px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{item.name}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                            {item.category}
                          </span>
                          {isLow && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                              Low Stock (≤ {item.min_stock})
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          {Number(item.unit_cost) > 0 ? `₹${Number(item.unit_cost).toLocaleString('en-IN')}/${item.unit}` : item.unit}
                          {item.supplier ? ` · Supplier: ${item.supplier}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                          <button
                            type="button"
                            onClick={() => adjustStock(item.id, -1)}
                            className="w-8 h-8 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-l-lg cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className={`px-3 text-xs font-bold min-w-[64px] text-center ${isLow ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-gray-100'}`}>
                            {item.quantity} {item.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustStock(item.id, 1)}
                            className="w-8 h-8 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-r-lg cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                          title="Delete item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: LAB & CROWNS ── */}
      {activeTab === 'lab' && (
        <LabCasesPanel showToast={showToast} onAlertCountChange={setLabAlertCount} />
      )}

      {/* ── ADD EXPENSE MODAL ── */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setShowExpenseModal(false)} />
          <div className="relative w-full max-w-lg max-h-[90dvh] bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Log Clinic Expense</h3>
              <button type="button" onClick={() => setShowExpenseModal(false)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="p-4 sm:p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={expenseForm.expense_date}
                    onChange={e => setExpenseForm(f => ({ ...f, expense_date: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="e.g. 1200"
                    value={expenseForm.amount}
                    onChange={e => setExpenseForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Category *</label>
                <select
                  value={expenseForm.category}
                  onChange={e => setExpenseForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                >
                  {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Payment Mode</label>
                  <select
                    value={expenseForm.payment_mode}
                    onChange={e => setExpenseForm(f => ({ ...f, payment_mode: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg uppercase"
                  >
                    {PAYMENT_MODES.map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Vendor / Payee</label>
                  <input
                    type="text"
                    placeholder="e.g. Dental Depot, MSEB"
                    value={expenseForm.vendor}
                    onChange={e => setExpenseForm(f => ({ ...f, vendor: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. 500 Rx pads printed, gloves box, electricity bill"
                  value={expenseForm.description}
                  onChange={e => setExpenseForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowExpenseModal(false)} className="h-9 px-4 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700">
                  Cancel
                </button>
                <button type="submit" disabled={savingExpense} className="h-9 px-4 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">
                  {savingExpense ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ADD INVENTORY MODAL ── */}
      {showInventoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setShowInventoryModal(false)} />
          <div className="relative w-full max-w-lg max-h-[90dvh] bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Add Inventory Item</h3>
              <button type="button" onClick={() => setShowInventoryModal(false)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddInventory} className="p-4 sm:p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Nitrile Gloves, Lidocaine 2%, Composite Syringe, Rx Pads"
                  value={itemForm.name}
                  onChange={e => setItemForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Category *</label>
                  <select
                    value={itemForm.category}
                    onChange={e => setItemForm(f => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  >
                    {INVENTORY_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Unit</label>
                  <input
                    type="text"
                    placeholder="pcs, boxes, strips, ml"
                    value={itemForm.unit}
                    onChange={e => setItemForm(f => ({ ...f, unit: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Quantity</label>
                  <input
                    type="number"
                    min="0"
                    value={itemForm.quantity}
                    onChange={e => setItemForm(f => ({ ...f, quantity: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Min Alert</label>
                  <input
                    type="number"
                    min="0"
                    value={itemForm.min_stock}
                    onChange={e => setItemForm(f => ({ ...f, min_stock: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Unit Cost (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={itemForm.unit_cost}
                    onChange={e => setItemForm(f => ({ ...f, unit_cost: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Supplier</label>
                <input
                  type="text"
                  placeholder="Optional supplier name"
                  value={itemForm.supplier}
                  onChange={e => setItemForm(f => ({ ...f, supplier: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowInventoryModal(false)} className="h-9 px-4 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700">
                  Cancel
                </button>
                <button type="submit" disabled={savingItem} className="h-9 px-4 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">
                  {savingItem ? 'Adding...' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
