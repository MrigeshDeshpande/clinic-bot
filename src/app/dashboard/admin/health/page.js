'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { Activity, Database, Clock, RefreshCw, CheckCircle2, XCircle, Play, ShieldAlert } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

const CRON_JOBS = [
  { name: 'Appointment Reminders', path: '/api/cron/reminders', schedule: 'Daily', desc: 'Sends next-day appointment reminders via WhatsApp' },
  { name: 'Due Reminders', path: '/api/cron/due-reminders', schedule: 'Daily', desc: 'Sends outstanding payment reminders' },
  { name: 'Follow-up Reminders', path: '/api/cron/follow-up-reminders', schedule: 'Daily', desc: 'Alerts patients with upcoming/overdue follow-ups' },
  { name: 'Evening Check-in', path: '/api/cron/evening-checkin', schedule: 'Evening', desc: 'Post-visit check-in messages' },
  { name: 'Feedback Requests', path: '/api/cron/feedback', schedule: 'Daily', desc: 'Sends review requests after completed visits' },
  { name: 'Daily Summary', path: '/api/cron/daily-summary', schedule: 'End of day', desc: 'Sends daily clinic summary report' },
];

export default function PlatformHealthPage() {
  const { showToast } = useContext(ToastContext) || {};
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [migrating, setMigrating] = useState(false);
  const [runningCron, setRunningCron] = useState(null);
  const [cronResults, setCronResults] = useState({});

  const loadHealth = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard/admin/health');
      const data = await res.json();
      setHealth(data);
    } catch (e) {
      setHealth({ ok: false, error: e.message });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadHealth();
  }, [loadHealth]);

  async function runMigrationsCheck() {
    setMigrating(true);
    try {
      const res = await fetch('/api/dashboard/admin/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'migrate' }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast?.(`Schema & migrations verified (${data.durationMs}ms)`, 'success');
        loadHealth();
      } else {
        showToast?.(data.error || 'Migration check failed', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setMigrating(false);
  }

  async function toggleCron(path, currentEnabled) {
    try {
      const res = await fetch('/api/dashboard/admin/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_cron', path, enabled: !currentEnabled }),
      });
      const data = await res.json();
      if (res.ok) {
        setHealth(prev => ({ ...prev, cronConfig: data.cronConfig }));
        showToast?.(`${path} ${!currentEnabled ? 'enabled' : 'paused'}`, 'success');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
  }

  async function triggerCron(path) {
    setRunningCron(path);
    try {
      const res = await fetch('/api/dashboard/admin/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'run_cron', path }),
      });
      const data = await res.json();
      setCronResults(prev => ({ ...prev, [path]: data }));
      if (data.ok) {
        showToast?.(`Executed ${path} (${data.durationMs}ms)`, 'success');
      } else {
        showToast?.(`Cron returned status ${data.status}`, 'error');
      }
    } catch {
      showToast?.('Failed to trigger cron', 'error');
    }
    setRunningCron(null);
  }

  const cronConfig = health?.cronConfig || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-200 dark:border-gray-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">System Health &amp; Crons</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Verify database schema, run migrations, pause or manually trigger cron jobs</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={migrating}
            onClick={runMigrationsCheck}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            {migrating ? 'Verifying...' : 'Run Schema Check'}
          </button>
          <button
            type="button"
            onClick={loadHealth}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Health Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">PostgreSQL (Neon)</span>
            <Database className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {health?.ok ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> Healthy ({health.tableCount} tables)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-red-600 dark:text-red-400">
                <XCircle className="w-4 h-4" /> {loading ? 'Checking...' : 'Error'}
              </span>
            )}
          </div>
          {health?.error && <p className="text-xs text-red-500 mt-1">{health.error}</p>}
        </div>

        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">DB Latency</span>
            <Activity className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-lg font-bold text-gray-900 dark:text-gray-100">
            {health?.dbLatencyMs != null ? `${health.dbLatencyMs} ms` : '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Cron Secret</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-sm font-bold text-gray-900 dark:text-gray-100">
            {health?.hasCronSecret ? 'Configured (Bearer auth)' : 'Not configured'}
          </p>
        </div>
      </div>

      {/* Cron Jobs Controls */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Cron Job Controls ({CRON_JOBS.length})</h2>
        </div>
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {CRON_JOBS.map(job => {
            const enabled = cronConfig[job.path]?.enabled !== false;
            const lastRun = cronResults[job.path];
            return (
              <div key={job.path} className="px-5 py-3.5 flex flex-col gap-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{job.name}</p>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                        {job.schedule}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{job.desc} · <code>{job.path}</code></p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleCron(job.path, enabled)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        enabled
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                      }`}
                    >
                      {enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      disabled={runningCron === job.path}
                      onClick={() => triggerCron(job.path)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      {runningCron === job.path ? 'Running...' : 'Run Now'}
                    </button>
                  </div>
                </div>
                {lastRun && (
                  <div className={`text-xs px-3 py-1.5 rounded-lg font-mono ${lastRun.ok ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300'}`}>
                    HTTP {lastRun.status} · {lastRun.durationMs}ms · {JSON.stringify(lastRun.result)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
