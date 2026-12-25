'use client';
import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Activity } from 'lucide-react';
import { getVisitModeLabel } from '@/lib/visitModes';
import BillingPanel from './BillingPanel';

const MEDICAL_SECTIONS = [
  {
    id: 'medical',
    title: 'Medical',
    fields: [
      { label: 'Chronic Conditions', key: 'chronicConditions', type: 'text' },
      { label: 'Allergies', key: 'allergies', type: 'text' },
      { label: 'Current Medications', key: 'medications', type: 'text' },
    ],
  },
  {
    id: 'dental',
    title: 'Dental',
    fields: [
      { label: 'Dental History', key: 'dentalHistory', type: 'textarea' },
    ],
  },
  {
    id: 'habits',
    title: 'Habits',
    nestedKey: 'habits',
    fields: [
      { label: 'Smoking', key: 'smoking', type: 'select', options: ['No', 'Occasional', 'Yes', 'Former', 'Current'] },
      { label: 'Alcohol', key: 'alcohol', type: 'select', options: ['No', 'Occasional', 'Yes'] },
      { label: 'Tobacco', key: 'tobacco', type: 'select', options: ['No', 'Yes'] },
      { label: 'Paan', key: 'paan', type: 'select', options: ['No', 'Yes'] },
      { label: 'Brushing', key: 'brushing', type: 'select', options: ['Once daily', 'Twice daily', 'Never'] },
    ],
  },
  {
    id: 'family',
    title: 'Family',
    fields: [
      { label: 'Family History', key: 'familyHistory', type: 'textarea' },
    ],
  },
];

function AlertBadge({ label, severity }) {
  const styles = {
    critical: 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300',
    chronic: 'bg-orange-50 dark:bg-orange-900/30 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300',
    note: 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300',
  };
  const icons = { critical: '🔴', chronic: '🟠', note: '🟡' };
  return (
    <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold leading-5 border ${styles[severity] || styles.note}`}>
      <span>{icons[severity] || '🟡'}</span>
      <span>{label}</span>
    </div>
  );
}

function severityOf(source) {
  if (source === 'allergy') return 'critical';
  if (source === 'chronic') return 'chronic';
  return 'note';
}

function MedicalHistoryPanel({ medicalHistory, onMedicalHistorySave, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState({});
  const [editingSection, setEditingSection] = useState(null);

  const mh = medicalHistory || {};

  function getValue(section, field) {
    if (section.nestedKey) {
      return mh[section.nestedKey]?.[field.key] || '';
    }
    return mh[field.key] || '';
  }

  function startEdit(section) {
    const initial = {};
    for (const field of section.fields) {
      initial[field.key] = getValue(section, field);
    }
    setValues(initial);
    setEditingSection(section.id);
  }

  async function handleSave(section) {
    if (!onMedicalHistorySave) return;
    setSaving(true);
    try {
      const payload = {};
      if (section.nestedKey) {
        const nested = { ...(mh[section.nestedKey] || {}) };
        for (const field of section.fields) {
          nested[field.key] = values[field.key] || '';
        }
        payload[section.nestedKey] = nested;
      } else {
        for (const field of section.fields) {
          payload[field.key] = values[field.key] || '';
        }
      }
      await onMedicalHistorySave(payload);
      setEditingSection(null);
    } catch {
      // handled by parent
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-t border-gray-100 dark:border-gray-800">
      <button type="button" onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 w-full px-4 py-3 text-sm font-semibold leading-5 text-gray-800 dark:text-gray-200 hover:text-gray-950 dark:hover:text-gray-50 transition-colors">
        {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 text-gray-400" />}
        <Activity className="w-3.5 h-3.5 text-gray-400" />
        Medical History
      </button>
      {open && (
        <div className="px-4 pb-3 space-y-3">
          {MEDICAL_SECTIONS.map(section => {
            const isEditing = editingSection === section.id;
            const hasValues = section.fields.some(f => getValue(section, f));
            return (
              <div key={section.id}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wide">{section.title}</span>
                  {!isEditing && (
                    <button type="button" onClick={() => startEdit(section)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors">
                      {hasValues ? 'Edit' : 'Add'}
                    </button>
                  )}
                </div>
                {!isEditing ? (
                  hasValues ? (
                    <div className="space-y-1">
                      {section.fields.map(field => {
                        const val = getValue(section, field);
                        if (!val) return null;
                        if (field.type === 'textarea') {
                          return <p key={field.key} className="text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap leading-6">{val}</p>;
                        }
                        return (
                          <div key={field.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2">
                            <span className="text-xs font-medium leading-5 text-gray-500 dark:text-gray-400">{field.label}</span>
                            <span className="text-sm leading-5 text-gray-900 dark:text-gray-100">{val}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm leading-5 text-gray-400 dark:text-gray-500 italic">None recorded</p>
                  )
                ) : (
                  <div className="space-y-2">
                    {section.fields.map(field => {
                      const val = values[field.key] || '';
                      if (field.type === 'select') {
                        return (
                          <div key={field.key}>
                            <label className="text-xs font-semibold leading-5 text-gray-600 dark:text-gray-300 mb-1 block">{field.label}</label>
                            <select value={val} onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
                              className="w-full px-2.5 py-1.5 text-sm leading-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800">
                              <option value="">—</option>
                              {field.options.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          </div>
                        );
                      }
                      if (field.type === 'textarea') {
                        return (
                          <div key={field.key}>
                            <label className="text-xs font-semibold leading-5 text-gray-600 dark:text-gray-300 mb-1 block">{field.label}</label>
                            <textarea value={val} onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
                              rows={2} className="w-full px-2.5 py-1.5 text-sm leading-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 resize-none" />
                          </div>
                        );
                      }
                      return (
                        <div key={field.key}>
                          <label className="text-xs font-semibold leading-5 text-gray-600 dark:text-gray-300 mb-1 block">{field.label}</label>
                          <input type="text" value={val} onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-sm leading-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800" />
                        </div>
                      );
                    })}
                    <div className="flex items-center gap-2 pt-1">
                      <button type="button" onClick={() => handleSave(section)} disabled={saving}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50">
                        {saving ? 'Saving...' : 'Save'}
                      </button>
                      <button type="button" onClick={() => setEditingSection(null)}
                        className="px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ContextSidebar({
  appointmentId,
  patientProfile,
  medicalHistory,
  patientVisits,
  form, setForm,
  submitting, visitMode,
  errors = {},
  selectedTreatments, treatmentFees, totalFees,
  consultationFee,
  medicines = [],
  medicineCharges = 0,
  onUpdateTreatmentFee,
  onUpdateConsultationFee,
  onEditPatient,
  onMedicalHistorySave,
  onToggleTreatment,
  onAdjustQuantity,
  getFee,
  // Modal section filter ('all' | 'history' | 'billing')
  sectionFilter = 'all',
  // Payment props
  paymentStatus, setPaymentStatus,
  paidAmount, setPaidAmount,
  paymentMethod, setPaymentMethod,
  transactionId, setTransactionId,
  sendingPaymentLink, sendPaymentLink,
  upiDeepLink, PAYMENT_METHODS, withPhonePrefix,
}) {
  const submitLabel = getVisitModeLabel(visitMode);
  const mh = medicalHistory || {};

  // Last visit date
  const lastVisitRaw = (patientVisits || []).length > 0
    ? patientVisits.reduce((latest, v) => v.date > latest ? v.date : latest, '')
    : null;
  const lastVisit = lastVisitRaw ? new Date(lastVisitRaw).toLocaleDateString() : null;
  const visitCount = (patientVisits || []).length;

  const alerts = [];
  if (mh.allergies) alerts.push({ label: `Allergy: ${mh.allergies}`, severity: severityOf('allergy') });
  if (mh.chronicConditions) alerts.push({ label: `Chronic: ${mh.chronicConditions}`, severity: severityOf('chronic') });

  const showHistory = sectionFilter === 'all' || sectionFilter === 'history';
  const showBilling = sectionFilter === 'all' || sectionFilter === 'billing';

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">

      {showHistory && (
        <>
          {/* ── PATIENT SUMMARY ── */}
          <div className="px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Patient Summary</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {lastVisit ? `Last: ${lastVisit}` : 'First visit'}
                {visitCount > 0 ? ` · ${visitCount} visit${visitCount !== 1 ? 's' : ''}` : ''}
              </span>
            </div>

            {/* Alerts */}
            {alerts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {alerts.map((a, i) => (
                  <AlertBadge key={i} label={a.label} severity={a.severity} />
                ))}
              </div>
            )}
          </div>

          {/* ── MEDICAL HISTORY ── */}
          <MedicalHistoryPanel
            medicalHistory={mh}
            onMedicalHistorySave={onMedicalHistorySave}
            defaultOpen={sectionFilter === 'history'}
          />
        </>
      )}

      {sectionFilter === 'all' && (
        <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800">
          <label className="block text-sm font-semibold leading-5 text-gray-700 dark:text-gray-300 mb-2">
            <Clock className="w-3 h-3 inline mr-1" />
            Follow-up
          </label>
          <div className="flex gap-2">
            <input type="date" value={form.followUpDate} onChange={e => setForm(f => ({ ...f, followUpDate: e.target.value }))}
              className="flex-1 px-2.5 py-1.5 text-sm leading-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800" />
            <input type="text" value={form.followUpInstructions} onChange={e => setForm(f => ({ ...f, followUpInstructions: e.target.value }))}
              placeholder="Instructions"
              className="flex-[2] px-2.5 py-1.5 text-sm leading-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 placeholder-gray-400" />
          </div>
        </div>
      )}

      {showBilling && (
        <>
          <BillingPanel
            defaultOpen={sectionFilter === 'billing' || !appointmentId}
            form={form} setForm={setForm}
            errors={errors}
            selectedTreatments={selectedTreatments} treatmentFees={treatmentFees} totalFees={totalFees}
            consultationFee={consultationFee}
            medicines={medicines} medicineCharges={medicineCharges}
            onUpdateTreatmentFee={onUpdateTreatmentFee}
            onUpdateConsultationFee={onUpdateConsultationFee}
            onToggleTreatment={onToggleTreatment}
            onAdjustQuantity={onAdjustQuantity}
            getFee={getFee}
            paymentStatus={paymentStatus} setPaymentStatus={setPaymentStatus}
            paidAmount={paidAmount} setPaidAmount={setPaidAmount}
            paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod}
            transactionId={transactionId} setTransactionId={setTransactionId}
            sendingPaymentLink={sendingPaymentLink} sendPaymentLink={sendPaymentLink}
            upiDeepLink={upiDeepLink} PAYMENT_METHODS={PAYMENT_METHODS} withPhonePrefix={withPhonePrefix}
            patientPhone={patientProfile?.phone}
          />

          {/* ── SAVE ── */}
          <div className="p-4 border-t border-gray-100 dark:border-gray-800">
            <button type="submit" disabled={submitting}
              className={`w-full py-2.5 text-sm font-semibold rounded-xl transition-colors active:scale-[0.99] ${
                submitting
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-gray-900 text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100'
              }`}>
              {submitting ? 'Saving...' : submitLabel}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
