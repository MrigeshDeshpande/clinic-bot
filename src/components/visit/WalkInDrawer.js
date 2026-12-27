import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Search } from 'lucide-react';

const LOCATIONS = ['Hudco', 'Bhilai', 'Durg', 'Nehru Nagar', 'Borsi'];

export default function WalkInDrawer({ onComplete, onClose, initialName = '', initialPhone = '' }) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('');
  const [location, setLocation] = useState('');
  const [showCustomLocation, setShowCustomLocation] = useState(false);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const searchCacheRef = useRef(new Map());

  // Patient search with debounce + cache
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const cacheKey = q.toLowerCase();
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      setSearchResults(cached);
      setSearching(false);
      return;
    }
    const abort = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/dashboard/patients/search?q=${encodeURIComponent(q)}`, { signal: abort.signal });
        const data = await res.json();
        const results = data.patients || [];
        searchCacheRef.current.set(cacheKey, results);
        setSearchResults(results);
      } catch {} finally {
        setSearching(false);
      }
    }, 150);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [searchQuery]);

  const selectExisting = useCallback(async (p) => {
    onComplete({
      id: p.id,
      name: p.name,
      phone: p.phone || '',
      age: p.age || '',
      sex: p.sex || '',
      location: p.location || '',
    });
  }, [onComplete]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setError('');
    setSubmitting(true);
    try {
      const result = await onComplete({
        name: name.trim() || 'Walk-in Patient',
        phone: phone || '',
        age: age || '',
        sex: sex || '',
        location: location || '',
        chiefComplaint: chiefComplaint.trim(),
      });
      if (result === false) {
        setError('Could not register patient. Check details and try again.');
      }
    } catch {
      setError('Could not register walk-in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [name, phone, age, sex, location, chiefComplaint, onComplete]);

  const isExistingPatient = searchQuery.trim().length >= 2 && searchResults.length > 0;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 animate-backdrop-in">
      <div className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[90dvh] bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden flex flex-col animate-scale-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">New Walk-in</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Select an existing patient or register a new one</p>
          </div>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-3.5 overflow-y-auto flex-1">
          {/* Search existing */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search existing patient..."
              className="w-full pl-8 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 transition-all" />
            {searching && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                <div className="w-3.5 h-3.5 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin" />
              </div>
            )}
          </div>

          {isExistingPatient && (
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg divide-y divide-gray-100 dark:divide-gray-800 max-h-[200px] overflow-y-auto">
              {searchResults.slice(0, 5).map(p => (
                <button key={p.id} type="button" onClick={() => selectExisting(p)}
                  className="w-full text-left px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{p.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{p.phone} · {p.age || '?'} yrs · {p.sex || '—'}</p>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <hr className="flex-1 border-gray-200 dark:border-gray-700" />
            <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">OR register new</span>
            <hr className="flex-1 border-gray-200 dark:border-gray-700" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              All fields are optional — fill in whatever details you have.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Patient Name <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
              </label>
              <input type="text" value={name} onChange={e => { setName(e.target.value); if (fieldErrors.name) setFieldErrors({}); if (error) setError(''); }} autoFocus
                className={`w-full px-3 py-2 bg-white dark:bg-gray-800 border rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 transition-all ${fieldErrors.name ? 'border-red-400 dark:border-red-600 focus:ring-red-200 dark:focus:ring-red-900/40' : 'border-gray-200 dark:border-gray-700 focus:ring-blue-500/20 focus:border-blue-500'}`}
                placeholder="Patient name" />
              {fieldErrors.name && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{fieldErrors.name}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Phone <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span></label>
              <div className="flex gap-1">
                <span className="px-2.5 py-2 text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">+91</span>
                <input type="tel" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="flex-1 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  placeholder="Phone number" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Age <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span></label>
              <input type="number" value={age} onChange={e => setAge(e.target.value)}
                min={0} max={150}
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                placeholder="Years" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Sex <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span></label>
              <select value={sex} onChange={e => setSex(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all">
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Location <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span></label>
              <div className="flex gap-2">
                <select value={showCustomLocation ? 'Other' : location} onChange={e => {
                  if (e.target.value === 'Other') { setShowCustomLocation(true); setLocation(''); }
                  else { setShowCustomLocation(false); setLocation(e.target.value); }
                }}
                  className="flex-1 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all">
                  <option value="">Select</option>
                  {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                  <option value="Other">Other</option>
                </select>
              </div>
              {showCustomLocation && (
                <input type="text" value={location} onChange={e => setLocation(e.target.value)}
                  placeholder="Enter location"
                  className="mt-2 w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all" />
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
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder-gray-400 dark:placeholder-gray-500"
              />
            </div>
            </div>

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            )}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button type="button" onClick={onClose}
                className="h-10 px-4 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={submitting}
                className="h-10 px-4 text-xs sm:text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap">
                {submitting ? 'Creating...' : 'Start Consultation'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
