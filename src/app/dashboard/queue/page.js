'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Phone, UserCheck, ArrowRight, Star } from 'lucide-react';
import { DateContext, ToastContext } from '../layout';
import { formatDateLong } from '@/lib/date';
import { fetchCached, invalidateFetchCache } from '@/lib/clientFetchCache';

export default function QueuePage() {
  const { selectedDate, setSelectedDate } = useContext(DateContext);
  const { showToast } = useContext(ToastContext);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [activeTab, setActiveTab] = useState('waiting'); // 'waiting' | 'in_session' | 'completed'
  const router = useRouter();

  const fetchQueue = useCallback(async (isManual) => {
    if (isManual) setRefreshing(true);
    try {
      const data = await fetchCached('/api/dashboard/appointments?date=' + selectedDate);
      setQueue(data.appointments || []);
    } catch (e) {
      console.error('Failed to fetch queue', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate]);

  useEffect(() => { fetchQueue(); }, [fetchQueue]);

  // Auto-refresh every 30 seconds (paused when tab is backgrounded)
  useEffect(() => {
    let visible = !document.hidden;
    const handler = () => { visible = !document.hidden; };
    document.addEventListener('visibilitychange', handler);
    const interval = setInterval(() => { if (visible) fetchQueue(); }, 30000);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', handler); };
  }, [fetchQueue]);

  async function handleArrival(appointmentId, status) {
    setActionLoading(appointmentId);
    try {
      const res = await fetch('/api/dashboard/arrival', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId, arrivalStatus: status }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(status === 'arrived' ? 'Patient has arrived' : 'Patient called in', 'success');
      } else {
        showToast(data.error || 'Failed to update status', 'error');
      }
    } catch {
      showToast('Network error', 'error');
    }
    setActionLoading(null);
    invalidateFetchCache('/api/dashboard/appointments?date=' + selectedDate);
    fetchQueue();
  }

  const waiting = queue.filter(a => a.status === 'confirmed' && a.arrival_status === 'scheduled');
  const arrived = queue.filter(a => a.status === 'confirmed' && a.arrival_status === 'arrived');
  const inSession = queue.filter(a => a.status === 'confirmed' && a.arrival_status === 'called');
  const completed = queue.filter(a => a.status === 'completed');

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="shimmer h-8 w-48 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => <div key={i} className="shimmer h-64 rounded-xl" />)}
        </div>
      </div>
    );
  }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const isToday = selectedDate === today;
  const totalRevenue = completed.reduce((sum, a) => sum + Number(a.consultation_fee || 0) + Number(a.treatment_charges || 0) + Number(a.medicine_charges || 0), 0);

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">Queue Board</h1>
            {isToday && <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">Today</span>}
          </div>
          <p className="text-gray-500 dark:text-gray-400 mt-0.5 text-xs">
            {formatDateLong(selectedDate)}
            {totalRevenue > 0 ? ` · ₹${totalRevenue.toLocaleString('en-IN')} collected` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            className="h-9 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            onClick={() => fetchQueue(true)}
            disabled={refreshing}
            className="h-9 flex items-center gap-1.5 px-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors disabled:opacity-50"
          >
            <svg className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
        {[
          { id: 'waiting', label: 'Waiting', count: waiting.length },
          { id: 'in_session', label: 'In Session', count: arrived.length + inSession.length },
          { id: 'completed', label: 'Completed', count: completed.length },
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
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

      {/* Active Tab Content */}
      <div>
        {/* Waiting Tab */}
        {activeTab === 'waiting' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Waiting</h2>
            </div>
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 rounded-full">{waiting.length}</span>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {waiting.length === 0 ? (
              <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-8 col-span-full">No patients waiting</p>
            ) : (
              waiting.map(a => (
                <div key={a.id} className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-3.5 border border-gray-100 dark:border-gray-700 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        {a.is_priority && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                        <span className="font-medium text-gray-900 dark:text-gray-100 text-sm">{a.patient_name || 'Patient'}</span>
                      </div>
                      <span className="text-xs text-gray-400 dark:text-gray-500 font-mono">{a.time?.slice(0, 5) || 'Walk-in'}</span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{a.treatment || 'Visit'}</p>
                  </div>
                  <button
                    onClick={() => handleArrival(a.id, 'arrived')}
                    disabled={actionLoading === a.id}
                    className="w-full py-2 text-xs font-semibold rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Mark Arrived
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
        )}

        {/* In Session Tab */}
        {activeTab === 'in_session' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-500" />
              <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm">In Session</h2>
            </div>
            <span className="text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-full">
              {arrived.length + inSession.length}
            </span>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {arrived.length === 0 && inSession.length === 0 ? (
              <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-8 col-span-full">No patients in session</p>
            ) : (
              <>
                {arrived.map(a => (
                  <div key={a.id} className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-3.5 border border-amber-200 dark:border-amber-800 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-gray-900 dark:text-gray-100 text-sm">{a.patient_name || 'Patient'}</span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">Arrived {a.arrived_at ? new Date(a.arrived_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{a.treatment || 'Visit'}</p>
                    </div>
                    <button
                      onClick={() => handleArrival(a.id, 'called')}
                      disabled={actionLoading === a.id}
                      className="w-full py-2 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800 transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call Patient
                    </button>
                  </div>
                ))}
                {inSession.map(a => (
                  <div key={a.id} className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-3.5 border border-blue-200 dark:border-blue-800 ring-1 ring-blue-300 dark:ring-blue-700 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-gray-900 dark:text-gray-100 text-sm">{a.patient_name || 'Patient'}</span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">{a.time?.slice(0, 5) || 'Walk-in'}</span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{a.treatment || 'Visit'}</p>
                    </div>
                    <button
                      onClick={() => router.push(`/dashboard/visit?appointmentId=${a.id}&name=${encodeURIComponent(a.patient_name || '')}&treatment=${encodeURIComponent(a.treatment || '')}&returnTo=queue&mode=completeAppointment`)}
                      className="w-full py-2 text-xs font-semibold rounded-lg bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/50 border border-green-200 dark:border-green-800 transition-all flex items-center justify-center gap-1.5"
                    >
                      <ArrowRight className="w-3.5 h-3.5" /> Start Visit
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
        )}

        {/* Completed Tab */}
        {activeTab === 'completed' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-green-500" />
              <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Completed</h2>
            </div>
            <span className="text-xs font-medium text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/30 px-2 py-0.5 rounded-full">{completed.length}</span>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {completed.length === 0 ? (
              <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-8 col-span-full">No completed visits</p>
            ) : (
              completed.map(a => (
                <div key={a.id} className="bg-green-50/50 dark:bg-green-900/10 rounded-xl p-3.5 border border-green-100 dark:border-green-800">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900 dark:text-gray-100 text-sm">{a.patient_name || 'Patient'}</span>
                    <span className="text-xs text-gray-400 dark:text-gray-500 font-mono">{a.time?.slice(0, 5) || 'Walk-in'}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{a.treatment || 'Visit'}</p>
                </div>
              ))
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
