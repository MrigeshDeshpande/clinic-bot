'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Bell, X, MessageSquare, IndianRupee, Clock } from 'lucide-react';

const SEEN_STORAGE_KEY = 'notif_seen_wa_v1';

function readSeenMap() {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(SEEN_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export default function NotificationPanel({ compact, placement = 'bottom-right' }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('whatsapp'); // 'whatsapp' | 'unpaid' | 'followups'
  const [seenMap, setSeenMap] = useState(() => readSeenMap());
  const [liveWaEvents, setLiveWaEvents] = useState([]);
  const ref = useRef(null);
  const portalRef = useRef(null);
  const esRef = useRef(null);

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const r = await fetch('/api/dashboard/notifications');
      if (r.ok) {
        const d = await r.json();
        setNotifications(d);
      }
    } catch {
      if (showSpinner) setNotifications(null);
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    fetchNotifications(false);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(false);
      }
    }, 45000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  // Subscribe to SSE stream for instant incoming WhatsApp notifications
  useEffect(() => {
    function connect() {
      const es = new EventSource('/api/dashboard/notifications/stream');
      esRef.current = es;

      es.onmessage = (event) => {
        if (event.data === 'connected' || event.data.startsWith(': keepalive')) return;
        try {
          const data = JSON.parse(event.data);
          if (data.kind === 'activity') return;
          setLiveWaEvents(prev => [{
            id: `live-${Date.now()}-${Math.random()}`,
            wa_id: data.waId || data.profileName || 'unknown',
            patient_id: data.patientId || null,
            patient_name: data.profileName || data.waId || 'Patient',
            created_at: new Date().toISOString(),
          }, ...prev].slice(0, 30));
          fetchNotifications(false);
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`WhatsApp from ${data.profileName || 'Patient'}`, {
              body: data.text?.slice(0, 100),
              icon: '/favicon.ico',
            });
          }
        } catch {}
      };

      es.onerror = () => {
        es.close();
        setTimeout(connect, 3000);
      };
    }

    connect();
    return () => esRef.current?.close();
  }, [fetchNotifications]);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current?.contains(e.target) || portalRef.current?.contains(e.target)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  function markSenderSeen(senderKey) {
    const next = { ...seenMap, [senderKey]: Date.now() };
    setSeenMap(next);
    try {
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    setLiveWaEvents(prev => prev.filter(e => (e.patient_id || e.wa_id) !== senderKey));
  }

  // Group unseen WhatsApp messages by sender (name + red count badge)
  const groupedUnseenWa = useMemo(() => {
    const all = [...liveWaEvents, ...(notifications?.whatsappMessages || [])];
    const groups = new Map();
    for (const msg of all) {
      const senderKey = msg.patient_id || msg.wa_id || msg.patient_name;
      if (!senderKey) continue;
      const msgTs = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
      const lastSeen = seenMap[senderKey] || 0;
      if (msgTs <= lastSeen) continue;

      const existing = groups.get(senderKey);
      if (existing) {
        existing.count += 1;
        if (msgTs > existing.latestTs) existing.latestTs = msgTs;
      } else {
        groups.set(senderKey, {
          senderKey,
          patientId: msg.patient_id || null,
          name: msg.patient_name || msg.wa_id || 'Patient',
          count: 1,
          latestTs: msgTs,
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.latestTs - a.latestTs);
  }, [liveWaEvents, notifications?.whatsappMessages, seenMap]);

  const unpaidList = notifications?.unpaidPatients || [];
  const followupsList = notifications?.overdueFollowups || [];
  const totalUnseenWa = groupedUnseenWa.reduce((sum, g) => sum + g.count, 0);
  const totalAlerts = totalUnseenWa + unpaidList.length + followupsList.length;

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      fetchNotifications(!notifications);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={handleToggle}
        className={`relative flex items-center gap-2 rounded-xl text-sm font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-700 dark:hover:text-gray-300 transition-all cursor-pointer ${
          compact ? 'justify-center p-2' : 'px-3.5 py-2.5 w-full'
        }`}
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {!compact && <span className="hidden sm:inline text-xs">Notifications</span>}
        {totalAlerts > 0 && (
          <span className={`absolute min-w-[16px] h-4 flex items-center justify-center px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none shadow-sm ${
            placement === 'bottom-right'
              ? 'top-0.5 right-0.5'
              : 'top-1.5 left-[22px] -translate-x-1/2 -translate-y-1/2'
          }`}>
            {totalAlerts > 99 ? '99+' : totalAlerts}
          </span>
        )}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <>
          <div className="fixed inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px] z-[9998] cursor-pointer" onClick={() => setOpen(false)} />
          <div ref={portalRef} className="fixed inset-x-3 top-14 max-h-[calc(100dvh-4.5rem)] flex flex-col sm:inset-x-auto sm:right-6 sm:top-14 sm:w-96 sm:max-h-[80vh] z-[9999] bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl dark:shadow-gray-900/60 overflow-hidden animate-scale-in">
            {/* Header */}
            <div className="px-4 pt-3.5 pb-2.5 border-b border-gray-100 dark:border-gray-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Notifications</h3>
                <button
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-all cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {/* 3 Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800/80">
                {[
                  { id: 'whatsapp', label: 'WhatsApp', count: totalUnseenWa },
                  { id: 'unpaid', label: 'Unpaid', count: unpaidList.length },
                  { id: 'followups', label: 'Follow-ups', count: followupsList.length },
                ].map(t => {
                  const isActive = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        isActive
                          ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-xs'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                      }`}
                    >
                      <span>{t.label}</span>
                      {t.count > 0 && (
                        <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                          {t.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 max-h-[360px] overflow-y-auto p-3 space-y-1.5">
              {loading ? (
                <div className="space-y-2 p-2 animate-pulse">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-10 bg-gray-100 dark:bg-gray-800 rounded-xl" />
                  ))}
                </div>
              ) : activeTab === 'whatsapp' ? (
                groupedUnseenWa.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 dark:text-gray-500">
                    <MessageSquare className="w-6 h-6 mx-auto mb-1.5 text-gray-300 dark:text-gray-600" />
                    No unread WhatsApp messages
                  </div>
                ) : (
                  groupedUnseenWa.map(sender => (
                    <button
                      key={sender.senderKey}
                      type="button"
                      onClick={() => {
                        markSenderSeen(sender.senderKey);
                        setOpen(false);
                        router.push(sender.patientId ? `/dashboard/patients/${sender.patientId}` : '/dashboard/patients');
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 hover:bg-blue-50 dark:hover:bg-blue-900/20 border border-gray-100 dark:border-gray-800 transition-colors cursor-pointer text-left"
                    >
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                        {sender.name}
                      </span>
                      <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {sender.count}
                      </span>
                    </button>
                  ))
                )
              ) : activeTab === 'unpaid' ? (
                unpaidList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 dark:text-gray-500">
                    <IndianRupee className="w-6 h-6 mx-auto mb-1.5 text-gray-300 dark:text-gray-600" />
                    No unpaid patients
                  </div>
                ) : (
                  <>
                    {unpaidList.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          router.push(p.patient_id ? `/dashboard/patients/${p.patient_id}` : '/dashboard/due-reminders');
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 hover:bg-orange-50 dark:hover:bg-orange-950/20 border border-gray-100 dark:border-gray-800 transition-colors cursor-pointer text-left"
                      >
                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                          {p.patient_name || 'Patient'}
                        </span>
                        <span className="text-xs font-semibold text-red-600 dark:text-red-400 shrink-0">
                          ₹{Number(p.balance_due).toLocaleString('en-IN')}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => { setOpen(false); router.push('/dashboard/due-reminders'); }}
                      className="w-full mt-1 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg transition-colors cursor-pointer"
                    >
                      Open Due Reminders →
                    </button>
                  </>
                )
              ) : (
                followupsList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 dark:text-gray-500">
                    <Clock className="w-6 h-6 mx-auto mb-1.5 text-gray-300 dark:text-gray-600" />
                    No follow-ups due
                  </div>
                ) : (
                  followupsList.map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(f.patient_id ? `/dashboard/patients/${f.patient_id}` : '/dashboard/appointments');
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/20 border border-gray-100 dark:border-gray-800 transition-colors cursor-pointer text-left"
                    >
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                        {f.patient_name || 'Patient'}
                      </span>
                      <span className="text-xs text-amber-600 dark:text-amber-400 shrink-0 font-mono">
                        {String(f.follow_up_date).slice(0, 10)}
                      </span>
                    </button>
                  ))
                )
              )}
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
