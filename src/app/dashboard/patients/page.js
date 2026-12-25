'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, Users, ChevronRight, Phone, Calendar, Activity, Stethoscope } from 'lucide-react';
import { formatDate } from '@/lib/date';
import { fetchCached } from '@/lib/clientFetchCache';

function PatientsPageFallback() {
  return <div className="p-8 text-center text-gray-400">Loading...</div>;
}

function PatientsPageInner() {
  const searchParams = useSearchParams();
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const searchRef = useRef(null);
  const router = useRouter();

  const fetchPatients = useCallback(async (q) => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams(q ? { q } : {});
      const data = await fetchCached(`/api/dashboard/patients?${params}`);
      const list = data?.patients ?? data;
      setPatients(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error('Failed to fetch patients', e);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPatients(search);
  }, [fetchPatients, search]);

  function getInitials(name) {
    if (!name || name === '?') return '?';
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  }

  const filteredPatients = patients.filter(p => {
    if (filter === 'returning') return (p.visit_count || 0) > 1;
    if (filter === 'walkin') return !p.last_visit_time && (p.visit_count || 0) > 0;
    return true;
  });

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">Patients</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Search records, view dental charts, or start a visit</p>
        </div>
        <div className="grid grid-cols-3 sm:flex items-center h-9 bg-gray-100 dark:bg-gray-800 p-0.5 rounded-lg border border-gray-200/60 dark:border-gray-700/60">
          {[
            ['all', `All (${patients.length})`],
            ['returning', 'Returning'],
            ['walkin', 'Walk-ins'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-full px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
          ref={searchRef}
          type="text"
          placeholder="Search by name or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
          >
            ✕
          </button>
        )}
      </div>

        {/* Patients List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 animate-pulse">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gray-200 dark:bg-gray-700" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/3" />
                    <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded w-1/4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-20">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-red-100 to-red-200 dark:from-red-900/30 dark:to-red-800/30 mb-6">
              <Activity className="w-10 h-10 text-red-400 dark:text-red-500" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Failed to load patients</h3>
            <p className="text-gray-500 dark:text-gray-400 text-sm max-w-sm mx-auto mb-4">{error}</p>
            <button
              onClick={() => fetchPatients(search)}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              Retry
            </button>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 text-center py-14 px-4">
            <Users className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No patients found</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto mt-1">
              {search || filter !== 'all' ? 'Try adjusting your search or filter' : 'Patients will appear here once they book appointments'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60">
                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Patient</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Phone</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Visits</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Last Visit</th>
                    <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredPatients.map((patient, idx) => (
                    <tr
                      key={`${patient.id}-${idx}`}
                      onClick={() => router.push(`/dashboard/patients/${patient.id}`)}
                      className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-200 font-semibold text-xs shrink-0">
                            {getInitials(patient.name)}
                          </div>
                          <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                            {patient.name === '?' ? 'Unknown Patient' : patient.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-600 dark:text-gray-300 tabular-nums">
                        {patient.phone || '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        {patient.visit_count > 0 ? (
                          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700">
                            <Activity className="w-3 h-3 text-gray-500 dark:text-gray-400" />
                            {patient.visit_count}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">0</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                        {patient.last_visit ? (
                          <span className="inline-flex items-center gap-1.5">
                            {formatDate(patient.last_visit)}
                            {!patient.last_visit_time && patient.visit_count > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                                Walk-in
                              </span>
                            )}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right" onClick={e => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => router.push(`/dashboard/visit?patientId=${patient.id}`)}
                            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer whitespace-nowrap"
                          >
                            <Stethoscope className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                            New Visit
                          </button>
                          <button
                            type="button"
                            onClick={() => router.push(`/dashboard/patients/${patient.id}`)}
                            className="h-8 px-3 inline-flex items-center gap-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
                          >
                            Profile
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet List */}
            <div className="md:hidden bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden">
              {filteredPatients.map((patient, idx) => (
                <div
                  key={`${patient.id}-${idx}`}
                  onClick={() => router.push(`/dashboard/patients/${patient.id}`)}
                  className="px-4 py-3.5 flex flex-col gap-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-200 font-semibold text-xs shrink-0">
                        {getInitials(patient.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {patient.name === '?' ? 'Unknown Patient' : patient.name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />{patient.phone || 'N/A'}</span>
                          {patient.last_visit && <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(patient.last_visit)}</span>}
                        </p>
                      </div>
                    </div>
                    {patient.visit_count > 0 && (
                      <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 shrink-0">
                        {patient.visit_count}v
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2" onClick={e => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/visit?patientId=${patient.id}`)}
                      className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 cursor-pointer"
                    >
                      <Stethoscope className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                      New Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/patients/${patient.id}`)}
                      className="h-9 inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    >
                      Profile
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

      <style jsx>{`
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-in {
          animation: slideUp 0.3s ease-out both;
        }
      `}</style>
    </div>
  );
}

export default function PatientsPage() {
  return (
    <Suspense fallback={<PatientsPageFallback />}>
      <PatientsPageInner />
    </Suspense>
  );
}
