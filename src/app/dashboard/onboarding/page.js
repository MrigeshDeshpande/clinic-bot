'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { Building2, Plus, Users, CalendarDays, MessageSquare, ArrowRightLeft, CheckCircle2, X, Trash2, RotateCcw } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

export default function ClinicOnboardingPage() {
  const { showToast, activeClinic, platformMode, refreshClinic } = useContext(ToastContext);
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    subtitle: 'Dental Care & Implant Center',
    slug: '',
    phone: '',
    email: '',
    address: '',
    upiId: '',
    whatsappPhoneNumberId: '',
    whatsappAccessToken: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });

  const loadClinics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard/clinics');
      if (res.status === 403) {
        setForbidden(true);
        setClinics([]);
        return;
      }
      const data = await res.json();
      setClinics(data.clinics || []);
    } catch {
      showToast?.('Failed to load clinics', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadClinics();
  }, [loadClinics]);

  async function handleOnboard(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/dashboard/clinics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to onboard clinic');
        return;
      }
      showToast?.(`${form.name} onboarded!`, 'success');
      setShowModal(false);
      setForm({
        name: '',
        subtitle: 'Dental Care & Implant Center',
        slug: '',
        phone: '',
        email: '',
        address: '',
        upiId: '',
        whatsappPhoneNumberId: '',
        whatsappAccessToken: '',
        adminName: '',
        adminEmail: '',
        adminPassword: '',
      });
      await loadClinics();
    } catch {
      setError('Network error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSwitchClinic(clinicId, clinicName) {
    try {
      const res = await fetch('/api/dashboard/clinics/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinicId }),
      });
      if (res.ok) {
        showToast?.(`Switched active workspace to ${clinicName}`, 'success');
        await refreshClinic?.();
        window.location.href = '/dashboard';
      } else {
        const d = await res.json();
        showToast?.(d.error || 'Failed to switch clinic', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
  }

  async function handleResetClinicData(clinic) {
    if (!window.confirm(`Wipe all patients, appointments, treatments, expenses, inventory, and messages for "${clinic.name}"? Staff logins and clinic settings will be kept. This cannot be undone.`)) return;
    try {
      const res = await fetch('/api/dashboard/clinics/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinicId: clinic.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.(`Cleared all clinical data for ${clinic.name}`, 'success');
        loadClinics();
        refreshClinic?.();
      } else {
        showToast?.(data.error || 'Failed to wipe clinic data', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
  }

  async function handleDeleteClinic(clinic) {
    if (!window.confirm(`Remove "${clinic.name}" and all its clinic data? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/dashboard/clinics?id=${encodeURIComponent(clinic.id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.(`Removed ${clinic.name}`, 'success');
        loadClinics();
        refreshClinic?.();
      } else {
        showToast?.(data.error || 'Failed to remove clinic', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
  }

  async function toggleActive(clinic) {
    try {
      const res = await fetch('/api/dashboard/clinics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clinic.id, isActive: !clinic.is_active }),
      });
      if (res.ok) {
        showToast?.(`${clinic.name} ${!clinic.is_active ? 'activated' : 'paused'}`, 'success');
        await loadClinics();
      }
    } catch {
      showToast?.('Failed to update clinic', 'error');
    }
  }

  if (forbidden) {
    return (
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 text-center max-w-lg mx-auto mt-8">
        <Building2 className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
        <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">Super Admin Access Required</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Only the platform super admin can onboard or switch between multiple clinics.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            Clinics &amp; Onboarding
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Onboard multiple dental clinics with isolated data, login credentials, and WhatsApp routing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="h-9 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Onboard Clinic
        </button>
      </div>

      {/* Clinics Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map(i => (
            <div key={i} className="h-44 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {clinics.map(c => {
            const isCurrent = activeClinic?.id === c.id;
            return (
              <div
                key={c.id}
                className={`bg-white dark:bg-gray-900 rounded-2xl border p-4 shadow-sm flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? 'border-blue-400 dark:border-blue-600 ring-1 ring-blue-400/30'
                    : 'border-gray-200 dark:border-gray-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 truncate">
                          {c.name}
                        </h2>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">
                            <CheckCircle2 className="w-3 h-3" />
                            Active
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          c.is_active
                            ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                        }`}>
                          {c.is_active ? 'Live' : 'Paused'}
                        </span>
                      </div>
                      {c.subtitle && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{c.subtitle}</p>
                      )}
                      <p className="text-[11px] font-mono text-gray-400 mt-0.5">slug: {c.slug}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 text-center">
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 flex items-center justify-center gap-1">
                        <Users className="w-3 h-3" /> Patients
                      </p>
                      <p className="text-sm font-bold text-gray-900 dark:text-gray-100">{c.patient_count || 0}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 text-center">
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 flex items-center justify-center gap-1">
                        <CalendarDays className="w-3 h-3" /> Visits
                      </p>
                      <p className="text-sm font-bold text-gray-900 dark:text-gray-100">{c.appointment_count || 0}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 text-center">
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 flex items-center justify-center gap-1">
                        <MessageSquare className="w-3 h-3" /> WhatsApp
                      </p>
                      <p className="text-[11px] font-semibold text-gray-800 dark:text-gray-200 truncate">
                        {c.whatsapp_phone_number_id ? 'Connected' : 'Not set'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleActive(c)}
                      className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                    >
                      {c.is_active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResetClinicData(c)}
                      title="Wipe all clinical/test data (keeps clinic, staff logins & settings)"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900/50 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Wipe Data
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClinic(c)}
                      title="Remove clinic"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                  {(!isCurrent || platformMode) && (
                    <button
                      type="button"
                      onClick={() => handleSwitchClinic(c.id, c.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Enter Clinic Workspace
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Onboard Clinic Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">Onboard New Clinic</h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleOnboard} className="p-4 sm:p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Clinic Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. SmileCraft Dental"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={form.subtitle}
                    onChange={e => setForm(f => ({ ...f, subtitle: e.target.value }))}
                    placeholder="Dental Care & Implant Center"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Clinic Phone</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                    placeholder="+91 9876543210"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">UPI ID</label>
                  <input
                    type="text"
                    value={form.upiId}
                    onChange={e => setForm(f => ({ ...f, upiId: e.target.value }))}
                    placeholder="clinic@upi"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">WhatsApp Phone Number ID</label>
                  <input
                    type="text"
                    value={form.whatsappPhoneNumberId}
                    onChange={e => setForm(f => ({ ...f, whatsappPhoneNumberId: e.target.value }))}
                    placeholder="Meta Phone Number ID"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">WhatsApp Access Token (optional)</label>
                  <input
                    type="password"
                    value={form.whatsappAccessToken}
                    onChange={e => setForm(f => ({ ...f, whatsappAccessToken: e.target.value }))}
                    placeholder="Uses default if blank"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
                <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">Clinic Admin Login Credentials</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={form.adminName}
                    onChange={e => setForm(f => ({ ...f, adminName: e.target.value }))}
                    placeholder="Doctor / Admin Name"
                    className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                  <input
                    type="email"
                    required
                    value={form.adminEmail}
                    onChange={e => setForm(f => ({ ...f, adminEmail: e.target.value }))}
                    placeholder="admin@clinic.com *"
                    className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={form.adminPassword}
                    onChange={e => setForm(f => ({ ...f, adminPassword: e.target.value }))}
                    placeholder="Password (6+ chars) *"
                    className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {error && <p className="text-xs text-red-600 dark:text-red-400 font-medium">{error}</p>}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Creating...' : 'Create Clinic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
