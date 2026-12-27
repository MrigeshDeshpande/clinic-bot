'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, Mail, ArrowRight, Sun, Moon, ShieldCheck, Building2, Sparkles } from 'lucide-react';
import { invalidateFetchCache } from '@/lib/clientFetchCache';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [dark, setDark] = useState(false);
  const [greeting, setGreeting] = useState('Welcome back');
  const router = useRouter();

  // Read dark mode preference from localStorage and apply to <html>
  useEffect(() => {
    const saved = localStorage.getItem('dashboard-dark-mode') === 'true';
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDark(saved);
    setGreeting(getGreeting());
    if (saved) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  function toggleDark() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('dashboard-dark-mode', String(next));
    if (next) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/dashboard/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() || undefined, password }),
      });

      if (res.ok) {
        const body = await res.json().catch(() => ({}));
        invalidateFetchCache('/api/dashboard');
        router.push(body.redirectTo || '/dashboard');
      } else {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Invalid password');
        setLoading(false);
      }
    } catch {
      setError('Network error — please try again');
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-[100dvh] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 via-blue-50/40 to-teal-50/50 dark:from-gray-950 dark:via-slate-900 dark:to-gray-950 px-4 py-8 transition-colors duration-300">
      {/* Subtle ambient background accents */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-400/15 dark:bg-blue-600/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-teal-400/15 dark:bg-teal-500/10 blur-3xl" />

      {/* Top-right theme toggle */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10">
        <button
          type="button"
          onClick={toggleDark}
          aria-label="Toggle theme"
          className="p-2.5 rounded-xl bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border border-gray-200/80 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white shadow-sm transition-all cursor-pointer"
        >
          {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>
      </div>

      {/* Main Card */}
      <div className="relative z-10 w-full max-w-md">
        <div className="bg-white/90 dark:bg-gray-900/90 backdrop-blur-xl border border-gray-200/80 dark:border-gray-800 rounded-3xl shadow-xl shadow-slate-200/60 dark:shadow-black/40 p-6 sm:p-8 transition-colors duration-200">
          {/* Portal Logo & Name */}
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-md shadow-blue-500/20 flex items-center justify-center">
                <Building2 className="w-8 h-8" />
              </div>
              <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-gray-900">
                <Sparkles className="w-3 h-3" />
              </span>
            </div>

            <h1 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-gray-100 leading-snug">
              AdhyayanX
            </h1>
          </div>

          {/* Welcome Banner */}
          <div className="mt-5 mb-6 rounded-2xl bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-teal-50/80 dark:from-blue-950/40 dark:via-slate-800/60 dark:to-teal-950/30 border border-blue-100/80 dark:border-blue-900/40 px-4 py-3.5 text-center">
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
              {greeting}
            </p>
            <p className="text-base font-semibold text-gray-900 dark:text-white mt-0.5">
              Sign in to your clinic
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Use your clinic email &amp; password, or master password for super-admin
            </p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="clinic-email" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5 ml-1">
                Clinic Email <span className="text-gray-400 font-normal">(optional for master login)</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none" />
                <input
                  id="clinic-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="doctor@clinic.com"
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/80 focus:bg-white dark:focus:bg-gray-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="clinic-password" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5 ml-1">
                Dashboard Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none" />
                <input
                  id="clinic-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/80 focus:bg-white dark:focus:bg-gray-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200/80 dark:border-red-800/60 px-3.5 py-2.5 text-red-600 dark:text-red-400 text-xs font-medium text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !password}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Open Clinic Dashboard
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer info */}
          <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-gray-400 dark:text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              Encrypted clinical access
            </span>
            <span className="inline-flex items-center gap-1.5 text-center">
              <Building2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              Multi-tenant clinical workspace
            </span>
          </div>
        </div>
        <p className="mt-4 text-center text-[11px] text-gray-400 dark:text-gray-500">
          Made with <span aria-label="love">❤️</span> by AdhyayanX Team
        </p>
      </div>
    </div>
  );
}
