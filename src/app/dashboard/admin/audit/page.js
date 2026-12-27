'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { ShieldCheck, CreditCard, Save, Download, CheckCircle2, Clock } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

const PLANS = ['trial', 'starter', 'growth', 'enterprise'];
const SUB_STATUSES = ['trial', 'active', 'past_due', 'suspended'];

export default function PlatformAuditPage() {
  const { showToast } = useContext(ToastContext) || {};
  const [activeTab, setActiveTab] = useState('plans');
  const [logs, setLogs] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [edits, setEdits] = useState({});
  const [actionFilter, setActionFilter] = useState('');
  const [clinicFilter, setClinicFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (actionFilter) qs.set('action', actionFilter);
      if (clinicFilter) qs.set('clinicId', clinicFilter);
      const res = await fetch(`/api/dashboard/admin/audit?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setLogs(data.logs || []);
        const list = data.clinics || [];
        setClinics(list);
        const init = {};
        for (const c of list) {
          init[c.id] = {
            plan: c.plan || 'starter',
            subscriptionStatus: c.subscription_status || 'active',
            monthlyPrice: Number(c.monthly_price || 0),
            trialEndsAt: c.trial_ends_at ? String(c.trial_ends_at).slice(0, 10) : '',
            maxUsers: Number(c.max_users || 5),
            features: {
              whatsapp_bot: c.features?.whatsapp_bot !== false,
              ai_tools: c.features?.ai_tools !== false,
              custom_branding: c.features?.custom_branding !== false,
            },
          };
        }
        setEdits(init);
      }
    } catch {
      showToast?.('Failed to load plans & audit log', 'error');
    }
    setLoading(false);
  }, [actionFilter, clinicFilter, showToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData]);

  async function saveClinicBilling(id) {
    setSavingId(id);
    try {
      const row = edits[id];
      const res = await fetch('/api/dashboard/clinics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          plan: row.plan,
          subscriptionStatus: row.subscriptionStatus,
          monthlyPrice: Number(row.monthlyPrice || 0),
          trialEndsAt: row.trialEndsAt || null,
          maxUsers: Number(row.maxUsers || 5),
          features: row.features,
          isActive: row.subscriptionStatus !== 'suspended',
        }),
      });
      if (res.ok) {
        showToast?.('Subscription & entitlements saved', 'success');
        loadData();
      } else {
        const d = await res.json().catch(() => ({}));
        showToast?.(d.error || 'Failed to save', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setSavingId(null);
  }

  function exportAuditCsv() {
    const header = 'Timestamp,Action,Clinic,Actor,Details\n';
    const rows = logs.map(l => [
      new Date(l.created_at).toISOString(),
      l.action,
      `"${(l.clinic_name || 'Platform').replace(/"/g, '""')}"`,
      l.actor || 'super_admin',
      `"${JSON.stringify(l.details || {}).replace(/"/g, '""')}"`,
    ].join(',')).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adhyayanx-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const uniqueActions = Array.from(new Set(logs.map(l => l.action)));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="border-b border-gray-200 dark:border-gray-800 pb-4">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">Plans &amp; Audit Log</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Configure clinic subscription tiers, seat limits, feature entitlements, and review platform activity
        </p>
      </div>

      {/* Segmented Tabs (matching Settings UI) */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('plans')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'plans'
              ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-xs'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          Subscriptions &amp; Feature Gates ({clinics.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'audit'
              ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-xs'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Audit Trail ({logs.length})
        </button>
      </div>

      {/* ── PLANS TAB ── */}
      {activeTab === 'plans' && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 animate-pulse space-y-3">
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
              <div className="h-10 bg-gray-100 dark:bg-gray-800 rounded w-full" />
            </div>
          ) : clinics.length === 0 ? (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 text-center py-14 px-4">
              <CreditCard className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No clinics onboarded yet</h3>
            </div>
          ) : clinics.map(c => {
            const row = edits[c.id];
            if (!row) return null;
            return (
              <div key={c.id} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs font-bold text-gray-700 dark:text-gray-200">
                      {(c.name || 'C').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{c.name}</p>
                      <p className="text-xs text-gray-400">{c.slug}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingId === c.id}
                    onClick={() => saveClinicBilling(c.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingId === c.id ? 'Saving...' : 'Save Plan'}
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 text-xs">
                    <div>
                      <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Plan Tier</label>
                      <select
                        value={row.plan}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], plan: e.target.value } }))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 capitalize text-sm"
                      >
                        {PLANS.map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Billing Status</label>
                      <select
                        value={row.subscriptionStatus}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], subscriptionStatus: e.target.value } }))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 capitalize text-sm"
                      >
                        {SUB_STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Monthly Fee (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={row.monthlyPrice}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], monthlyPrice: e.target.value } }))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Trial / Renewal</label>
                      <input
                        type="date"
                        value={row.trialEndsAt}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], trialEndsAt: e.target.value } }))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Max Staff Seats</label>
                      <input
                        type="number"
                        min={1}
                        value={row.maxUsers}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], maxUsers: e.target.value } }))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    {[
                      ['whatsapp_bot', 'WhatsApp Bot'],
                      ['ai_tools', 'AI Voice & OCR'],
                      ['custom_branding', 'Custom Branding'],
                    ].map(([key, label]) => (
                      <label
                        key={key}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                          row.features[key]
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(row.features[key])}
                          onChange={e => setEdits(p => ({
                            ...p,
                            [c.id]: { ...p[c.id], features: { ...p[c.id].features, [key]: e.target.checked } },
                          }))}
                          className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── AUDIT LOG TAB ── */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Super-Admin Activity ({logs.length})</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={clinicFilter}
                onChange={e => setClinicFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
              >
                <option value="">All clinics</option>
                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select
                value={actionFilter}
                onChange={e => setActionFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
              >
                <option value="">All actions</option>
                {uniqueActions.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <button
                type="button"
                onClick={exportAuditCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {loading ? (
            <p className="p-6 text-sm text-gray-400">Loading audit events...</p>
          ) : logs.length === 0 ? (
            <div className="text-center py-14 px-4">
              <Clock className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No audit events recorded</h3>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60">
                  <th className="text-left px-5 py-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Action</th>
                  <th className="text-left px-5 py-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Clinic</th>
                  <th className="text-left px-5 py-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden md:table-cell">Details</th>
                  <th className="text-right px-5 py-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                {logs.map(log => {
                  const detailText = log.details
                    ? Object.entries(log.details)
                        .filter(([, v]) => v !== undefined && v !== null && v !== '')
                        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                        .join(' · ')
                    : '';
                  return (
                    <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td className="px-5 py-3">
                        <span className="px-2 py-0.5 rounded-md font-mono font-semibold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-medium text-gray-900 dark:text-gray-100">
                        {log.clinic_name || 'Platform'}
                      </td>
                      <td className="px-5 py-3 text-gray-500 dark:text-gray-400 max-w-md truncate hidden md:table-cell">
                        {detailText || '—'}
                      </td>
                      <td className="px-5 py-3 text-right text-gray-400 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
