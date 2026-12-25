'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { FlaskConical, Plus, Search, AlertTriangle, CheckCircle2, Clock, Trash2, X } from 'lucide-react';

const CASE_TYPES = [
  'Zirconia Crown',
  'PFM Crown',
  'E-Max Crown',
  'Bridge',
  'Implant Crown',
  'Complete Denture',
  'Partial Denture',
  'Aligner / Retainer',
  'Night Guard',
  'Other',
];

const SHADES = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'C1', 'C2', 'BL1', 'BL2'];

const STATUS_BADGES = {
  sent: { label: 'Sent to Lab', cls: 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' },
  in_lab: { label: 'In Lab', cls: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' },
  ready: { label: 'Ready at Clinic', cls: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' },
  delivered: { label: 'Delivered', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400' },
  cancelled: { label: 'Cancelled', cls: 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400' },
};

function formatDate(d) {
  if (!d) return '—';
  return String(d).slice(0, 10);
}

export default function LabCasesPanel({ showToast, onAlertCountChange }) {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [toothNumber, setToothNumber] = useState('');
  const [caseType, setCaseType] = useState('Zirconia Crown');
  const [labName, setLabName] = useState('');
  const [shade, setShade] = useState('A2');
  const [dueDate, setDueDate] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCases = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (query.trim()) params.set('q', query.trim());
      const res = await fetch(`/api/dashboard/lab-cases?${params.toString()}`);
      const data = await res.json();
      setCases(data.cases || []);
      onAlertCountChange?.(data.dueAlertCount || 0);
    } catch {
      showToast?.('Failed to load lab cases', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, query, showToast, onAlertCountChange]);

  useEffect(() => {
    const t = setTimeout(loadCases, query ? 200 : 0);
    return () => clearTimeout(t);
  }, [loadCases, query]);

  // Patient search inside New Lab Case modal
  useEffect(() => {
    if (!showModal || patientQuery.trim().length < 2 || selectedPatient) {
      setPatientResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/dashboard/patients/search?q=${encodeURIComponent(patientQuery.trim())}`);
        const d = await res.json();
        setPatientResults(d.patients || []);
      } catch {
        setPatientResults([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [patientQuery, showModal, selectedPatient]);

  async function handleCreate(e) {
    e.preventDefault();
    const pName = selectedPatient?.name || patientQuery.trim();
    if (!pName) {
      showToast?.('Patient name is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/dashboard/lab-cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: selectedPatient?.id || null,
          patientName: pName,
          patientPhone: selectedPatient?.phone || null,
          toothNumber: toothNumber.trim() || null,
          caseType,
          labName: labName.trim() || null,
          shade: shade || null,
          dueDate: dueDate || null,
          cost: cost ? Number(cost) : 0,
          notes: notes.trim(),
        }),
      });
      if (res.ok) {
        showToast?.('Lab case added', 'success');
        setShowModal(false);
        setPatientQuery('');
        setSelectedPatient(null);
        setToothNumber('');
        setLabName('');
        setDueDate('');
        setCost('');
        setNotes('');
        await loadCases();
      } else {
        const d = await res.json();
        showToast?.(d.error || 'Failed to add lab case', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id, nextStatus) {
    try {
      const res = await fetch('/api/dashboard/lab-cases', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      if (res.ok) {
        showToast?.(`Updated to ${STATUS_BADGES[nextStatus]?.label || nextStatus}`, 'success');
        await loadCases();
      }
    } catch {
      showToast?.('Failed to update status', 'error');
    }
  }

  async function deleteCase(id) {
    if (!window.confirm('Delete this lab case?')) return;
    try {
      const res = await fetch(`/api/dashboard/lab-cases?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast?.('Lab case removed', 'success');
        await loadCases();
      }
    } catch {
      showToast?.('Failed to delete', 'error');
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3.5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-0 w-full sm:min-w-[200px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search patient, crown, tooth, lab..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-gray-100 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'sent', label: 'Sent' },
              { id: 'in_lab', label: 'In Lab' },
              { id: 'ready', label: 'Ready' },
              { id: 'delivered', label: 'Delivered' },
            ].map(s => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  statusFilter === s.id
                    ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New Lab Case
        </button>
      </div>

      {/* Cases List */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-20 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse" />
          ))}
        </div>
      ) : cases.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-10 text-center">
          <FlaskConical className="w-9 h-9 text-gray-300 dark:text-gray-600 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">No lab cases yet</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Track crowns, bridges, dentures, and aligners sent to external labs.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800">
          {cases.map(c => {
            const badge = STATUS_BADGES[c.status] || STATUS_BADGES.sent;
            return (
              <div
                key={c.id}
                className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  c.is_urgent ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {c.patient_id ? (
                      <Link
                        href={`/dashboard/patients/${c.patient_id}`}
                        className="text-sm font-bold text-gray-900 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {c.patient_name}
                      </Link>
                    ) : (
                      <span className="text-sm font-bold text-gray-900 dark:text-gray-100">{c.patient_name}</span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {c.is_overdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">
                        <AlertTriangle className="w-3 h-3" />
                        Overdue
                      </span>
                    )}
                    {!c.is_overdue && c.is_urgent && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                        <Clock className="w-3 h-3" />
                        Due / Visit Soon
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-gray-700 dark:text-gray-300 font-medium">
                    {c.case_type}
                    {c.tooth_number ? ` · Tooth #${c.tooth_number}` : ''}
                    {c.shade ? ` · Shade ${c.shade}` : ''}
                    {c.lab_name ? ` · Lab: ${c.lab_name}` : ''}
                    {Number(c.cost) > 0 ? ` · ₹${Number(c.cost).toLocaleString('en-IN')}` : ''}
                  </p>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500">
                    Sent: {formatDate(c.sent_date)}
                    {c.due_date ? ` · Due: ${formatDate(c.due_date)}` : ''}
                    {c.next_appointment_date ? ` · Next Visit: ${formatDate(c.next_appointment_date)}` : ''}
                    {c.notes ? ` · ${c.notes}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {c.status === 'sent' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(c.id, 'in_lab')}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                    >
                      In Lab
                    </button>
                  )}
                  {(c.status === 'sent' || c.status === 'in_lab') && (
                    <button
                      type="button"
                      onClick={() => updateStatus(c.id, 'ready')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Ready
                    </button>
                  )}
                  {c.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(c.id, 'delivered')}
                      className="px-2.5 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold cursor-pointer"
                    >
                      Mark Delivered
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteCase(c.id)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Lab Case Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">New Lab / Crown Case</h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-4 sm:p-5 space-y-3">
              <div className="relative">
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Patient *</label>
                <input
                  type="text"
                  value={patientQuery}
                  onChange={e => { setPatientQuery(e.target.value); setSelectedPatient(null); }}
                  placeholder="Search or enter patient name..."
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  required
                />
                {patientResults.length > 0 && !selectedPatient && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-10 max-h-40 overflow-y-auto">
                    {patientResults.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => { setSelectedPatient(p); setPatientQuery(p.name); setPatientResults([]); }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center justify-between"
                      >
                        <span className="font-semibold text-gray-900 dark:text-gray-100">{p.name}</span>
                        <span className="text-gray-400 font-mono">{p.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Case / Prosthesis *</label>
                  <select
                    value={caseType}
                    onChange={e => setCaseType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  >
                    {CASE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">FDI Tooth #</label>
                  <input
                    type="text"
                    value={toothNumber}
                    onChange={e => setToothNumber(e.target.value)}
                    placeholder="e.g. 36 or 11-13"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Shade</label>
                  <select
                    value={shade}
                    onChange={e => setShade(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  >
                    <option value="">—</option>
                    {SHADES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Lab Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={cost}
                    onChange={e => setCost(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Lab Name</label>
                  <input
                    type="text"
                    value={labName}
                    onChange={e => setLabName(e.target.value)}
                    placeholder="e.g. DentCare Lab"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Margin, occlusion, etc."
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-600 dark:text-gray-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Create Lab Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
