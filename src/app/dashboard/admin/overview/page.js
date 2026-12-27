'use client';

import { useState, useEffect, useContext } from 'react';
import Link from 'next/link';
import { Building2, IndianRupee, AlertTriangle, Clock, CheckCircle2, PauseCircle, ArrowRightLeft, Search } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

export default function PlatformOverviewPage() {
  const { showToast, switchClinic } = useContext(ToastContext) || {};
  const [data, setData] = useState({ totals: {}, clinics: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    fetch('/api/dashboard/admin/overview')
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setData({ totals: d.totals || {}, clinics: d.clinics || [] }))
      .catch(() => showToast?.('Failed to load platform overview', 'error'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { totals, clinics } = data;

  const kpis = [
    { label: 'Active Clinics', value: `${totals.active_clinics ?? 0} / ${totals.total_clinics ?? 0}`, icon: Building2, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400' },
    { label: 'Active MRR', value: `₹${Number(totals.mrr ?? 0).toLocaleString('en-IN')}`, icon: IndianRupee, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400' },
    { label: 'Trials / Past Due', value: `${totals.trial_clinics ?? 0} / ${totals.past_due_clinics ?? 0}`, icon: Clock, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-400' },
    { label: 'Setup Incomplete', value: totals.setup_incomplete ?? 0, icon: AlertTriangle, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400' },
  ];

  const filtered = clinics.filter(c => {
    if (statusFilter === 'active' && !c.is_active) return false;
    if (statusFilter === 'paused' && c.is_active) return false;
    if (statusFilter === 'incomplete' && c.whatsapp_phone_number_id && (c.active_users || 0) > 0) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (c.name || '').toLowerCase().includes(q) || (c.slug || '').toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-200 dark:border-gray-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">Platform Overview</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            SaaS business health, onboarding readiness, and subscription status across clinics
          </p>
        </div>
        <Link
          href="/dashboard/onboarding"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors self-start"
        >
          <Building2 className="w-4 h-4" />
          Onboard Clinic
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center gap-3.5 shadow-xs">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${k.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-gray-500 dark:text-gray-400">{k.label}</p>
                <p className="text-lg font-bold text-gray-900 dark:text-gray-100">
                  {loading ? '—' : k.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search clinics by name or slug..."
            className="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
        <div className="inline-flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl h-10 self-start">
          {[['all', 'All'], ['active', 'Active'], ['paused', 'Paused'], ['incomplete', 'Setup Needed']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === key
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 animate-pulse flex items-center gap-4">
              <div className="w-9 h-9 rounded-lg bg-gray-200 dark:bg-gray-700" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
                <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 text-center py-14 px-4">
          <Building2 className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No clinics match this filter</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Adjust your search or status filter above</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3 px-5">Clinic</th>
                  <th className="py-3 px-5">Plan &amp; Billing</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5">Setup Checklist</th>
                  <th className="py-3 px-5">Last Activity</th>
                  <th className="py-3 px-5 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                {filtered.map(c => {
                  const hasWa = Boolean(c.whatsapp_phone_number_id);
                  const hasStaff = (c.active_users || 0) > 0;
                  const hasUpi = Boolean(c.upi_id);
                  return (
                    <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs font-bold text-gray-700 dark:text-gray-200 shrink-0">
                            {(c.name || 'C').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900 dark:text-gray-100">{c.name}</p>
                            <p className="text-xs text-gray-400">{c.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 capitalize">
                            {c.plan || 'starter'}
                          </span>
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                            ₹{Number(c.monthly_price || 0).toLocaleString('en-IN')}/mo
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 capitalize mt-0.5">{c.subscription_status || 'active'}</p>
                      </td>
                      <td className="py-3.5 px-5">
                        {c.is_active ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                            <PauseCircle className="w-3.5 h-3.5" /> Paused
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className={`px-2 py-0.5 rounded-md font-medium ${hasWa ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                            {hasWa ? '✓ WhatsApp' : '✗ WhatsApp'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md font-medium ${hasStaff ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                            {hasStaff ? `✓ ${c.active_users} Staff` : '✗ Staff'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md font-medium ${hasUpi ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'}`}>
                            {hasUpi ? '✓ UPI' : '— UPI'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-xs text-gray-500 dark:text-gray-400">
                        {c.last_activity_at ? new Date(c.last_activity_at).toLocaleDateString() : 'No activity yet'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await switchClinic?.(c.id);
                            window.location.href = '/dashboard';
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          Enter
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map(c => (
              <div key={c.id} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{c.name}</p>
                    <p className="text-xs text-gray-400">{c.slug} · {c.plan || 'starter'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await switchClinic?.(c.id);
                      window.location.href = '/dashboard';
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Enter
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
