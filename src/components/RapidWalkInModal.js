'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { X, Search, ArrowRight } from 'lucide-react';
import { VISIT_MODES } from '@/lib/visitModes';
import { invalidateFetchCache } from '@/lib/clientFetchCache';

const PHONE_PREFIX = '+91';
const LOCATIONS = ['Hudco', 'Bhilai', 'Durg', 'Nehru Nagar', 'Borsi'];

function stripPhonePrefix(v) { return v?.replace(/^(\+91|91)/, '') || v || ''; }
function withPhonePrefix(v) { const s = stripPhonePrefix(v); return s ? `${PHONE_PREFIX}${s}` : ''; }

export default function RapidWalkInModal({ onClose, showToast }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('');
  const [location, setLocation] = useState('');
  const [showCustomLocation, setShowCustomLocation] = useState(false);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [searchResults, setSearchResults] = useState([]);
  const [searchState, setSearchState] = useState('idle');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [phoneMatches, setPhoneMatches] = useState([]);
  const [addingFamilyMember, setAddingFamilyMember] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const nameInputRef = useRef(null);
  const searchAbortRef = useRef(null);
  const phoneAbortRef = useRef(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (selectedPatient) {
      setSearchResults([]);
      setSearchState('idle');
      return;
    }
    const q = name.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchState('idle');
      return;
    }
    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const ctrl = new AbortController();
      searchAbortRef.current = ctrl;
      setSearchState('searching');
      try {
        const res = await fetch(`/api/dashboard/patients/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = await res.json();
        if (ctrl.signal.aborted) return;
        const list = data.patients || [];
        setSearchResults(list);
        setHighlightedIndex(list.length > 0 ? 0 : -1);
        setSearchState(list.length > 0 ? 'success' : 'empty');
      } catch (e) {
        if (e.name !== 'AbortError') setSearchState('idle');
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [name, selectedPatient]);

  useEffect(() => {
    if (selectedPatient || phone.length < 10) {
      setPhoneMatches([]);
      return;
    }
    const timer = setTimeout(async () => {
      phoneAbortRef.current?.abort();
      const ctrl = new AbortController();
      phoneAbortRef.current = ctrl;
      try {
        const res = await fetch(`/api/dashboard/patients/search?q=${encodeURIComponent(`+91${phone}`)}`, { signal: ctrl.signal });
        const data = await res.json();
        if (ctrl.signal.aborted) return;
        const exact = (data.patients || []).filter(p => (p.phone || '').replace(/\D/g, '').slice(-10) === phone);
        setPhoneMatches(exact);
      } catch (e) {
        if (e.name !== 'AbortError') setPhoneMatches([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [phone, selectedPatient]);

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function selectPatient(p) {
    setSelectedPatient(p);
    setName(p.name || '');
    setPhone((p.phone || '').replace(/\D/g, '').slice(-10));
    setAge(p.age?.toString() || '');
    setSex(p.sex || '');
    const loc = p.location || '';
    setLocation(loc);
    setShowCustomLocation(Boolean(loc && !LOCATIONS.includes(loc)));
    setSearchResults([]);
    setSearchState('idle');
    setPhoneMatches([]);
  }

  async function handleCreateFamilyAndSelect() {
    if (!name.trim() || phone.length < 10) return;
    setAddingFamilyMember(true);
    setError('');
    try {
      const res = await fetch('/api/dashboard/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: `+91${phone}`,
          age: age ? parseInt(age, 10) : null,
          sex: sex || '',
          location: location || '',
          allowSharedPhone: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.patient) {
        selectPatient(data.patient);
        showToast?.(`Added ${data.patient.name} under +91 ${phone}`, 'success');
      } else {
        setError(data.error || 'Could not add family member');
      }
    } catch {
      setError('Network error while adding family member');
    } finally {
      setAddingFamilyMember(false);
    }
  }

  function navigateToConsultation(patientId) {
    const params = new URLSearchParams({
      patientId,
      mode: VISIT_MODES.CREATE_WALK_IN,
    });
    if (chiefComplaint.trim()) {
      params.set('cc', chiefComplaint.trim());
    }
    onClose();
    router.push(`/dashboard/visit?${params.toString()}`);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (selectedPatient?.id) {
      navigateToConsultation(selectedPatient.id);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/dashboard/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim() || 'Walk-in Patient',
          phone: withPhonePrefix(phone) || null,
          age: age ? parseInt(age, 10) : null,
          sex: sex || '',
          location: location || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.patient?.id) {
        invalidateFetchCache('/api/dashboard/patients');
        navigateToConsultation(data.patient.id);
      } else {
        setError(data.error || 'Could not start walk-in consultation');
        setSaving(false);
      }
    } catch {
      setError('Network error — please try again');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center animate-backdrop-in">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl shadow-2xl dark:shadow-gray-900/80 border border-gray-200 dark:border-gray-700 w-full max-w-2xl mx-3 sm:mx-4 max-h-[90dvh] flex flex-col overflow-hidden animate-scale-in" onClick={e => e.stopPropagation()}>
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-base">New Walk-in</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">All fields are optional — opens consultation &amp; tooth chart</p>
          </div>
          <button onClick={onClose} className="p-1.5 -mr-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 dark:text-gray-500 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 no-scrollbar">
          <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative">
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Patient Name <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none" />
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={e => { setName(e.target.value); setSelectedPatient(null); if (error) setError(''); }}
                    onKeyDown={e => {
                      if (searchState === 'success' && searchResults.length > 0) {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedIndex(prev => (prev + 1) % searchResults.length);
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedIndex(prev => (prev - 1 + searchResults.length) % searchResults.length);
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          if (highlightedIndex >= 0 && highlightedIndex < searchResults.length) {
                            selectPatient(searchResults[highlightedIndex]);
                          }
                        }
                      }
                    }}
                    placeholder="Type patient name..."
                    className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors placeholder-gray-400 dark:placeholder-gray-500"
                  />
                  {searchState === 'searching' && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="w-3.5 h-3.5 border-2 border-gray-200 dark:border-gray-600 border-t-blue-500 rounded-full animate-spin" />
                    </div>
                  )}
                </div>
                {searchState === 'success' && !selectedPatient && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-lg dark:shadow-gray-900/50 z-10 overflow-hidden">
                    {searchResults.map((p, i) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => selectPatient(p)}
                        onMouseEnter={() => setHighlightedIndex(i)}
                        ref={el => { if (highlightedIndex === i && el) el.scrollIntoView({ block: 'nearest' }); }}
                        className={`w-full text-left px-4 py-2.5 transition-colors flex items-center gap-3 border-b border-gray-50 dark:border-gray-700 last:border-0 ${
                          highlightedIndex === i
                            ? 'bg-gray-100 dark:bg-gray-700'
                            : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
                        }`}
                      >
                        <span className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-xs font-semibold text-gray-600 dark:text-gray-300 shrink-0">
                          {(p.name || '?')[0].toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{p.name}</p>
                          <p className="text-xs text-gray-400 dark:text-gray-500">{p.phone || 'No phone'} · {p.age ? `${p.age} yrs` : '—'}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                  Phone <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 py-2.5 bg-gray-100 dark:bg-gray-700 border border-r-0 border-gray-200 dark:border-gray-600 rounded-l-xl text-sm font-medium text-gray-600 dark:text-gray-300 shrink-0">{PHONE_PREFIX}</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="9876543210"
                    className="flex-1 px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-r-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors placeholder-gray-400 dark:placeholder-gray-500"
                  />
                </div>
              </div>

              {phoneMatches.length > 0 && !selectedPatient && (
                <div className="sm:col-span-2 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                      Existing patients on +91 {phone}:
                    </span>
                    {name.trim().length >= 2 && phone.length === 10 && !phoneMatches.some(p => p.name.toLowerCase() === name.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={handleCreateFamilyAndSelect}
                        disabled={addingFamilyMember}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {addingFamilyMember ? 'Linking...' : `+ Add "${name.trim()}" as Family Member`}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {phoneMatches.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => selectPatient(p)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-700 text-xs font-medium text-gray-800 dark:text-gray-200 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"
                      >
                        {p.name}{p.age ? ` (${p.age}y)` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                  Age <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={150}
                  value={age}
                  onChange={e => setAge(e.target.value)}
                  placeholder="Years"
                  className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                  Sex <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <select
                  value={sex}
                  onChange={e => setSex(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                >
                  <option value="">Select</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                  Location <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <select
                  value={showCustomLocation ? 'Other' : location}
                  onChange={e => {
                    if (e.target.value === 'Other') { setShowCustomLocation(true); setLocation(''); }
                    else { setShowCustomLocation(false); setLocation(e.target.value); }
                  }}
                  className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                >
                  <option value="">Select</option>
                  {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                  <option value="Other">Other</option>
                </select>
                {showCustomLocation && (
                  <input
                    type="text"
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                    placeholder="Enter location"
                    className="mt-2 w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Chief Complaint (CC) <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={chiefComplaint}
                  onChange={e => setChiefComplaint(e.target.value)}
                  placeholder="e.g. Pain in lower right back tooth since 3 days..."
                  className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors placeholder-gray-400 dark:placeholder-gray-500"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/30 rounded-lg px-3 py-2 border border-red-100 dark:border-red-800">
                <X className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-400 text-xs sm:text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {saving ? 'Opening...' : (
                  <>
                    <span>Start Consultation</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
