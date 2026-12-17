'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { X, Stethoscope, IndianRupee, Ban, UserRound, AlertTriangle, Clock, Wallet } from 'lucide-react';

function formatDate(d) {
  if (!d) return '';
  const dateStr = typeof d === 'string' ? d.slice(0, 10) : String(d).slice(0, 10);
  const dt = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AppointmentDetailsModal({ appointment, onClose, onQuickCheckout, showToast }) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [context, setContext] = useState({ loading: !!appointment?.patient_id, patient: null, lastVisit: null, outstanding: 0 });

  useEffect(() => {
    if (!appointment?.patient_id) {
      setContext({ loading: false, patient: null, lastVisit: null, outstanding: 0 });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/dashboard/patients/${appointment.patient_id}`, { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        const patient = data?.patient || null;
        const visits = Array.isArray(data?.visits) ? data.visits : [];
        const lastVisit = visits.find(v => v.status === 'completed') || visits[0] || null;
        const outstanding = visits
          .filter(v => v.status === 'completed')
          .reduce((sum, v) => {
            const total = Number(v.consultation_fee || 0) + Number(v.treatment_charges || 0) + Number(v.medicine_charges || 0);
            const paid = Number(v.paid_amount || 0);
            return sum + Math.max(0, total - paid);
          }, 0);
        setContext({ loading: false, patient, lastVisit, outstanding });
      } catch {
        if (!cancelled) setContext({ loading: false, patient: null, lastVisit: null, outstanding: 0 });
      }
    })();
    return () => { cancelled = true; };
  }, [appointment?.patient_id]);

  async function handleCancel() {
    if (!confirm('Cancel this appointment?')) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/dashboard/appointments`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: appointment.id, status: 'cancelled' }),
      });
      if (res.ok) {
        showToast?.('Appointment cancelled', 'info');
        onClose?.();
      } else {
        const data = await res.json();
        showToast?.(data.error || 'Failed to cancel', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    } finally {
      setCancelling(false);
    }
  }

  const arrivalLabel = {
    scheduled: 'Scheduled',
    arrived: 'Arrived',
    called: 'In Session',
  }[appointment.arrival_status] || 'Scheduled';

  const arrivalColor = {
    scheduled: 'text-gray-500 dark:text-gray-400',
    arrived: 'text-amber-600 dark:text-amber-400',
    called: 'text-blue-600 dark:text-blue-400',
  }[appointment.arrival_status] || 'text-gray-500 dark:text-gray-400';

  const isConfirmed = appointment.status === 'confirmed';
  const isCompleted = appointment.status === 'completed';
  const allergies = context.patient?.allergies?.trim();
  const chronic = context.patient?.chronic_conditions?.trim();
  const meds = context.patient?.medications?.trim();
  const hasAlerts = Boolean(allergies || chronic || meds);
  const lastVisit = context.lastVisit;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center animate-backdrop-in">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl shadow-2xl dark:shadow-gray-900/80 border border-gray-200 dark:border-gray-700 w-full max-w-sm mx-4 max-h-[90vh] flex flex-col overflow-hidden animate-scale-in" onClick={e => e.stopPropagation()}>
        <div className="px-5 pt-5 pb-4 border-b border-gray-100 dark:border-gray-800 flex items-start justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center text-sm font-bold text-gray-600 dark:text-gray-300 shrink-0">
              {(appointment.patient_name || '?')[0].toUpperCase()}
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-gray-100">{appointment.patient_name || 'Patient'}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {appointment.time ? appointment.time.slice(0, 5) : 'Walk-in'} · {appointment.treatment || 'Visit'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 -mr-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 dark:text-gray-500 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 no-scrollbar">

        <div className="px-5 py-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isConfirmed ? 'bg-emerald-500' : isCompleted ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className="text-sm text-gray-700 dark:text-gray-300 capitalize">{appointment.status}</span>
            {isConfirmed && (
              <>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span className={`text-sm ${arrivalColor}`}>{arrivalLabel}</span>
              </>
            )}
          </div>

          {appointment.date && (
            <p className="text-xs text-gray-400 dark:text-gray-500">
              {new Date(appointment.date + 'T' + (appointment.time || '00:00')).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          )}

          {context.loading && appointment.patient_id && (
            <p className="text-xs text-gray-400 dark:text-gray-500">Loading patient context…</p>
          )}

          {hasAlerts && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold">Clinical alerts</span>
              </div>
              {allergies && <p className="text-xs text-amber-800 dark:text-amber-200"><span className="font-medium">Allergies:</span> {allergies}</p>}
              {chronic && <p className="text-xs text-amber-800 dark:text-amber-200"><span className="font-medium">Conditions:</span> {chronic}</p>}
              {meds && <p className="text-xs text-amber-800 dark:text-amber-200"><span className="font-medium">Meds:</span> {meds}</p>}
            </div>
          )}

          {lastVisit && (
            <div className="rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                <Clock className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold">Last visit</span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 ml-auto">{formatDate(lastVisit.date)}</span>
              </div>
              {lastVisit.treatment && <p className="text-xs text-gray-700 dark:text-gray-300"><span className="font-medium">Treatment:</span> {lastVisit.treatment}</p>}
              {(lastVisit.chief_complaint || lastVisit.diagnosis) && (
                <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                  <span className="font-medium">{lastVisit.chief_complaint ? 'Complaint:' : 'Diagnosis:'}</span> {lastVisit.chief_complaint || lastVisit.diagnosis}
                </p>
              )}
            </div>
          )}

          {context.outstanding > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-red-100 dark:border-red-900/40 bg-red-50/70 dark:bg-red-900/10 px-3 py-2">
              <div className="flex items-center gap-1.5 text-red-700 dark:text-red-300">
                <Wallet className="w-3.5 h-3.5" />
                <span className="text-xs font-medium">Outstanding balance</span>
              </div>
              <span className="text-sm font-semibold text-red-700 dark:text-red-300">₹{context.outstanding.toLocaleString('en-IN')}</span>
            </div>
          )}
        </div>

        <div className="px-5 pb-5 space-y-2">
          {isConfirmed && (
            <>
              <button
                onClick={() => { router.push(`/dashboard/visit?appointmentId=${appointment.id}&mode=completeAppointment`); }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-semibold rounded-xl hover:bg-gray-800 dark:hover:bg-gray-100 transition-all active:scale-[0.98]"
              >
                <Stethoscope className="w-4 h-4" />
                Start Visit
              </button>

              {appointment.patient_id && (
                <button
                  onClick={() => { router.push(`/dashboard/patients/${appointment.patient_id}`); }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-all active:scale-[0.98]"
                >
                  <UserRound className="w-4 h-4" />
                  Open Patient Chart
                </button>
              )}

              <button
                onClick={() => { onQuickCheckout?.(appointment); }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-all active:scale-[0.98]"
              >
                <IndianRupee className="w-4 h-4" />
                Quick Checkout
              </button>

              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm font-medium rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                <Ban className="w-4 h-4" />
                {cancelling ? 'Cancelling...' : 'Cancel Appointment'}
              </button>
            </>
          )}

          {isCompleted && (
            <>
              <button
                onClick={() => { router.push(`/dashboard/visit?appointmentId=${appointment.id}&mode=editCompletedVisit`); }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-semibold rounded-xl hover:bg-gray-800 dark:hover:bg-gray-100 transition-all active:scale-[0.98]"
              >
                <Stethoscope className="w-4 h-4" />
                Open Visit Record
              </button>
              {appointment.patient_id && (
                <button
                  onClick={() => { router.push(`/dashboard/patients/${appointment.patient_id}`); }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-all active:scale-[0.98]"
                >
                  <UserRound className="w-4 h-4" />
                  Open Patient Chart
                </button>
              )}
            </>
          )}

          {!isConfirmed && !isCompleted && (
            <>
              {appointment.patient_id && (
                <button
                  onClick={() => { router.push(`/dashboard/patients/${appointment.patient_id}`); }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-all active:scale-[0.98]"
                >
                  <UserRound className="w-4 h-4" />
                  Open Patient Chart
                </button>
              )}
              <p className="text-center text-sm text-gray-400 dark:text-gray-500 py-2">This appointment is {appointment.status}</p>
            </>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
