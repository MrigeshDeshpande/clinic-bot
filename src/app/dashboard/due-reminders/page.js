'use client';

import { useState, useEffect, useContext } from 'react';
import { Bell, Clock, CheckCircle, XCircle, Loader2, RefreshCw, DollarSign, ChevronDown, ChevronUp, Send, User } from 'lucide-react';
import { ToastContext } from '../layout';

function formatTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function DueRemindersPage() {
  const { showToast } = useContext(ToastContext);
  const [logs, setLogs] = useState([]);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendingIds, setSendingIds] = useState(new Set());
  const [result, setResult] = useState(null);
  const [expandedLog, setExpandedLog] = useState(null);
  const [activeTab, setActiveTab] = useState('queue'); // 'queue' | 'history'

  useEffect(() => {
    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchData() {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard/due-reminders');
      const data = await res.json();
      if (res.ok) {
        setLogs(data.logs || []);
        setQueue(data.queue || []);
      } else {
        showToast(data.error || 'Failed to load data', 'error');
      }
    } catch {
      showToast('Network error loading data', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function sendReminders(appointmentId) {
    const isIndividual = !!appointmentId;
    if (isIndividual) {
      setSendingIds(prev => new Set(prev).add(appointmentId));
    } else {
      setSending(true);
    }
    setResult(null);
    try {
      const res = await fetch('/api/dashboard/due-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appointmentId ? { appointmentId } : {}),
      });
      const data = await res.json();
      if (res.ok) {
        setResult({ type: 'success', data, individual: isIndividual });
        showToast(`Sent ${data.sent} due reminder(s)`, 'success');
        fetchData();
      } else {
        setResult({ type: 'error', error: data.error || 'Failed to send' });
        showToast(data.error || 'Failed to send reminders', 'error');
      }
    } catch {
      setResult({ type: 'error', error: 'Network error' });
      showToast('Network error sending reminders', 'error');
    } finally {
      setSending(false);
      if (isIndividual) {
        setSendingIds(prev => { const next = new Set(prev); next.delete(appointmentId); return next; });
      }
    }
  }

  return (
    <div className="animate-fade-in max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-6">
        <div>
          <h1 className="text-base sm:text-xl font-bold text-gray-900 dark:text-gray-100">Due Reminders</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Send payment reminders to patients with outstanding dues
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 shrink-0 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => sendReminders()}
            disabled={sending || queue.length === 0}
            className="flex-1 sm:flex-none h-9 flex items-center justify-center gap-1.5 px-3.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-all disabled:opacity-50 shrink-0 cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            {sending ? 'Sending...' : `Send to All (${queue.length})`}
          </button>
        </div>
      </div>

      {/* Result Banner */}
      {result && (
        <div className={`mb-6 p-4 rounded-xl border text-sm ${
          result.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
            : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400'
        }`}>
          {result.type === 'success' ? (
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {result.individual ? 'Reminder sent' : 'Reminders sent successfully'}
                </p>
                <p className="text-xs mt-0.5 opacity-80">
                  {result.data.sent} of {result.data.total} sent
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>{result.error}</span>
            </div>
          )}
        </div>
      )}

      {/* Quick Stats */}
      {queue.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-6">
          {[
            { label: 'With Dues', value: queue.length, cardCls: 'bg-orange-50 dark:bg-orange-900/20 border-orange-100 dark:border-orange-800', valCls: 'text-orange-700 dark:text-orange-400' },
            { label: 'Outstanding', value: `₹${queue.reduce((s, q) => s + Number(q.due), 0).toLocaleString('en-IN')}`, cardCls: 'bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800', valCls: 'text-red-700 dark:text-red-400' },
            { label: 'Triggers', value: logs.length, cardCls: 'bg-gray-50 dark:bg-gray-900/20 border-gray-100 dark:border-gray-800', valCls: 'text-gray-900 dark:text-gray-100' },
          ].map(s => (
            <div key={s.label} className={`${s.cardCls} border rounded-xl p-2.5 sm:p-4`}>
              <p className="text-[11px] sm:text-xs font-medium text-gray-500 dark:text-gray-400 truncate">{s.label}</p>
              <p className={`text-base sm:text-2xl font-bold leading-tight mt-0.5 truncate ${s.valCls}`}>
                {s.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-1 grid grid-cols-2 gap-1 w-full sm:max-w-md mb-4 sm:mb-6">
        {[
          { id: 'queue', label: 'Pending Dues', count: queue.length },
          { id: 'history', label: 'Trigger History', count: logs.length },
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                isActive
                  ? 'bg-blue-500 text-white dark:bg-blue-600'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
              }`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Queue Table */}
      {activeTab === 'queue' && (
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm mb-6">
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-3 sm:py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="text-sm sm:text-base font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <User className="w-4 h-4 text-gray-400" />
            Patients with Dues
            {queue.length > 0 && (
              <span className="text-xs font-normal text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">
                {queue.length}
              </span>
            )}
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-gray-300 dark:text-gray-600 mx-auto mb-2" />
            <p className="text-sm text-gray-400 dark:text-gray-500">Loading patients...</p>
          </div>
        ) : queue.length === 0 ? (
          <div className="p-8 text-center">
            <DollarSign className="w-8 h-8 text-gray-200 dark:text-gray-700 mx-auto mb-2" />
            <p className="text-sm text-gray-400 dark:text-gray-500">No patients with pending dues</p>
            <p className="text-xs text-gray-300 dark:text-gray-600 mt-1">
              Complete a visit with partial payment to see it here
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50 dark:divide-gray-800">
            {queue.map(appt => (
              <div key={appt.id} className="flex items-center justify-between px-3.5 sm:px-5 py-3 sm:py-3.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                    {appt.patientName || 'Unknown'}
                  </p>
                  <p className="text-[11px] sm:text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                    {formatDate(appt.date)} {appt.time ? `at ${appt.time.slice(0, 5)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
                  <span className="text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400">
                    ₹{Number(appt.due).toLocaleString('en-IN')}
                  </span>
                  <button
                    onClick={() => sendReminders(appt.id)}
                    disabled={sendingIds.has(appt.id) || !appt.waId}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    title={!appt.waId ? 'No WhatsApp number on file' : 'Send reminder'}
                  >
                    {sendingIds.has(appt.id) ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Send className="w-3 h-3" />
                    )}
                    Send
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* History Table */}
      {activeTab === 'history' && (
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-3 sm:py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="text-sm sm:text-base font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <Clock className="w-4 h-4 text-gray-400" />
            Trigger History
            {logs.length > 0 && (
              <span className="text-xs font-normal text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">
                {logs.length}
              </span>
            )}
          </h2>
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-gray-300 dark:text-gray-600 mx-auto mb-2" />
            <p className="text-sm text-gray-400 dark:text-gray-500">Loading history...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center">
            <Clock className="w-8 h-8 text-gray-200 dark:text-gray-700 mx-auto mb-2" />
            <p className="text-sm text-gray-400 dark:text-gray-500">No reminder history yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50 dark:divide-gray-800">
            {logs.map(log => (
              <div key={log.id}>
                <button
                  onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                  className="w-full flex items-center justify-between px-3.5 sm:px-5 py-3 sm:py-3.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors text-left gap-2"
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                      log.triggered_by === 'manual'
                        ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                        : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700'
                    }`}>
                      {log.triggered_by}
                    </span>
                    <div className="min-w-0">
                      <p className="text-base font-medium text-gray-900 dark:text-gray-100 truncate">
                        {log.total_appointments} appt(s), {log.sent_count} sent
                      </p>
                      <p className="text-sm text-gray-400 dark:text-gray-500">
                        {formatTime(log.triggered_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {Number(log.template_sent_count) > 0 && (
                      <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-gray-800 px-1.5 py-0.5 rounded">
                        {log.template_sent_count} sent
                      </span>
                    )}
                    {expandedLog === log.id ? (
                      <ChevronUp className="w-4 h-4 text-gray-300 dark:text-gray-600" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gray-300 dark:text-gray-600" />
                    )}
                  </div>
                </button>

                {expandedLog === log.id && log.details?.appointments && (
                  <div className="px-5 pb-3 pl-14">
                    <div className="bg-gray-50 dark:bg-gray-800/50 rounded-lg p-3 space-y-1.5">
                      <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1.5">Appointments</p>
                      {log.details.appointments.map((a, i) => (
                        <div key={i} className="flex items-center justify-between text-sm">
                          <span className="text-gray-700 dark:text-gray-300 truncate">{a.name || 'Unknown'}</span>
                          <span className="text-gray-500 dark:text-gray-400 font-medium shrink-0 ml-2">₹{a.due} due</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
