'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { MessageSquare, CheckCircle2, AlertCircle, Save, Search, IndianRupee, Mail } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

export default function PlatformIntegrationsPage() {
  const { showToast } = useContext(ToastContext) || {};
  const [clinics, setClinics] = useState([]);
  const [edits, setEdits] = useState({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const loadClinics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard/clinics');
      const data = await res.json();
      if (res.ok) {
        const list = data.clinics || [];
        setClinics(list);
        const init = {};
        for (const c of list) {
          init[c.id] = {
            whatsappPhoneNumberId: c.whatsapp_phone_number_id || '',
            upiId: c.upi_id || '',
            phone: c.phone || '',
            email: c.email || '',
          };
        }
        setEdits(init);
      }
    } catch {
      showToast?.('Failed to load integrations', 'error');
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadClinics();
  }, [loadClinics]);

  async function saveRow(id) {
    setSavingId(id);
    try {
      const res = await fetch('/api/dashboard/clinics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...edits[id] }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.('Integration settings saved', 'success');
        loadClinics();
      } else {
        showToast?.(data.error || 'Failed to save', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setSavingId(null);
  }

  const connectedCount = clinics.filter(c => Boolean(c.whatsapp_phone_number_id)).length;
  const filtered = clinics.filter(c => {
    if (filter === 'connected' && !c.whatsapp_phone_number_id) return false;
    if (filter === 'missing' && c.whatsapp_phone_number_id) return false;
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
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">WhatsApp &amp; Integrations</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {connectedCount} of {clinics.length} clinic{clinics.length === 1 ? '' : 's'} connected to Meta WhatsApp Cloud API
          </p>
        </div>
        <div className="inline-flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl h-9 self-start">
          {[['all', 'All'], ['connected', 'Connected'], ['missing', 'Not Set']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search clinics by name or slug..."
          className="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 animate-pulse space-y-3">
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
              <div className="h-9 bg-gray-100 dark:bg-gray-800 rounded w-full" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 text-center py-14 px-4">
          <MessageSquare className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No clinics match this filter</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Adjust your search or status filter above</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(c => {
            const row = edits[c.id] || {};
            const connected = Boolean(c.whatsapp_phone_number_id);
            return (
              <div key={c.id} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs font-bold text-gray-700 dark:text-gray-200">
                      {(c.name || 'C').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{c.name}</h2>
                        {connected ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" /> Connected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                            <AlertCircle className="w-3 h-3" /> Not Configured
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400">{c.slug}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingId === c.id}
                    onClick={() => saveRow(c.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingId === c.id ? 'Saving...' : 'Save Integration'}
                  </button>
                </div>

                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                      WhatsApp Phone Number ID
                    </label>
                    <div className="relative">
                      <MessageSquare className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={row.whatsappPhoneNumberId || ''}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], whatsappPhoneNumberId: e.target.value } }))}
                        placeholder="Meta Phone Number ID"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:bg-white dark:focus:bg-gray-800 focus:border-blue-500 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                      Clinic UPI ID
                    </label>
                    <div className="relative">
                      <IndianRupee className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={row.upiId || ''}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], upiId: e.target.value } }))}
                        placeholder="clinic@upi"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:bg-white dark:focus:bg-gray-800 focus:border-blue-500 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                      Contact Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={row.email || ''}
                        onChange={e => setEdits(p => ({ ...p, [c.id]: { ...p[c.id], email: e.target.value } }))}
                        placeholder="clinic@email.com"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:bg-white dark:focus:bg-gray-800 focus:border-blue-500 outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
