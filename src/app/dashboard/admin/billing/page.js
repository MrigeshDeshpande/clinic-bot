'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { IndianRupee, Lock, Unlock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

export default function PlatformBillingPage() {
  const { showToast } = useContext(ToastContext) || {};
  const [clinics, setClinics] = useState([]);
  const [forms, setForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const loadClinics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard/admin/audit');
      const data = await res.json();
      if (res.ok) {
        const list = data.clinics || [];
        setClinics(list);
        const init = {};
        for (const c of list) {
          init[c.id] = {
            amountDue: Number(c.amount_due || c.monthly_price || 0),
            paymentNotice: c.payment_notice || `Your AdhyayanX subscription payment of ₹${Number(c.amount_due || c.monthly_price || 0).toLocaleString('en-IN')} is pending. Please clear the dues to resume clinic access.`,
          };
        }
        setForms(init);
      } else {
        showToast?.(data.error || 'Failed to load billing data', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadClinics();
  }, [loadClinics]);

  async function handleLock(c) {
    setSavingId(c.id);
    const f = forms[c.id] || {};
    const amountDue = Number(f.amountDue || 0);
    try {
      const res = await fetch('/api/dashboard/clinics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: c.id,
          billingLocked: true,
          subscriptionStatus: 'past_due',
          amountDue,
          paymentNotice: f.paymentNotice || `Payment of ₹${amountDue.toLocaleString('en-IN')} is due.`,
        }),
      });
      if (res.ok) {
        showToast?.(`Paused screen view for ${c.name} with payment notice`, 'success');
        loadClinics();
      } else {
        const d = await res.json().catch(() => ({}));
        showToast?.(d.error || 'Failed to pause clinic screen', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setSavingId(null);
  }

  async function handleUnlock(c) {
    setSavingId(c.id);
    try {
      const res = await fetch('/api/dashboard/clinics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: c.id,
          billingLocked: false,
          subscriptionStatus: 'active',
          amountDue: 0,
        }),
      });
      if (res.ok) {
        showToast?.(`Marked paid & unlocked ${c.name}`, 'success');
        loadClinics();
      } else {
        showToast?.('Failed to unlock clinic', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setSavingId(null);
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-gray-200 dark:border-gray-800 pb-4">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Billing &amp; Screen Access Lock</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Pause a clinic&apos;s dashboard screen when payment is overdue and display a custom payment notice with the amount due
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {loading ? (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-sm text-gray-400">
            Loading clinics billing status...
          </div>
        ) : clinics.length === 0 ? (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-sm text-gray-400">
            No clinics found.
          </div>
        ) : clinics.map(c => {
          const f = forms[c.id] || { amountDue: 0, paymentNotice: '' };
          const locked = Boolean(c.billing_locked);
          return (
            <div key={c.id} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">{c.name}</h2>
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 capitalize">
                      {c.plan || 'starter'} · ₹{Number(c.monthly_price || 0).toLocaleString('en-IN')}/mo
                    </span>
                    {locked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                        <AlertTriangle className="w-3.5 h-3.5" /> Screen Paused (Due ₹{Number(c.amount_due || 0).toLocaleString('en-IN')})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Active &amp; Unlocked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">{c.slug}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {locked ? (
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => handleUnlock(c)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Mark Paid &amp; Unlock
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={savingId === c.id}
                    onClick={() => handleLock(c)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {locked ? 'Update Notice' : 'Pause Screen & Request Payment'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-gray-500 mb-1">Amount Due (₹)</label>
                  <div className="relative">
                    <IndianRupee className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min={0}
                      value={f.amountDue}
                      onChange={e => setForms(p => ({ ...p, [c.id]: { ...p[c.id], amountDue: e.target.value } }))}
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-gray-500 mb-1">Payment Notice Shown to Clinic</label>
                  <input
                    value={f.paymentNotice}
                    onChange={e => setForms(p => ({ ...p, [c.id]: { ...p[c.id], paymentNotice: e.target.value } }))}
                    placeholder="Please pay ₹2,999 via UPI to resume clinic access."
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
