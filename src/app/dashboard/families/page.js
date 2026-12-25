'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import Link from 'next/link';
import { Users, Phone, Plus, Search, UserPlus, ArrowRight, Stethoscope, X } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';
import { RELATIONSHIP_LABELS } from '@/lib/familyUtils';

function formatPhone(p) {
  if (!p) return '';
  const digits = p.replace(/\D/g, '').slice(-10);
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return p;
}

export default function FamiliesPage() {
  const { showToast } = useContext(ToastContext);
  const [families, setFamilies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  // Add member modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalPhone, setModalPhone] = useState('');
  const [modalPrimaryId, setModalPrimaryId] = useState(null);
  const [modalExistingNames, setModalExistingNames] = useState([]);
  const [memberName, setMemberName] = useState('');
  const [memberAge, setMemberAge] = useState('');
  const [memberSex, setMemberSex] = useState('');
  const [memberRel, setMemberRel] = useState('child');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadFamilies = useCallback(async (searchTerm, includeAll) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim().length >= 2) params.set('q', searchTerm.trim());
      if (includeAll) params.set('all', '1');
      const res = await fetch(`/api/dashboard/families?${params.toString()}`);
      const data = await res.json();
      setFamilies(data.families || []);
    } catch {
      showToast?.('Failed to load family accounts', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadFamilies(query, showAll);
    }, query ? 250 : 0);
    return () => clearTimeout(t);
  }, [query, showAll, loadFamilies]);

  function openAddModal(family = null) {
    setFormError('');
    setMemberName('');
    setMemberAge('');
    setMemberSex('');
    setMemberRel('child');
    if (family) {
      setModalPhone((family.phone || '').replace(/\D/g, '').slice(-10));
      setModalPrimaryId(family.primaryPatientId || null);
      setModalExistingNames((family.members || []).map(m => m.name));
    } else {
      setModalPhone('');
      setModalPrimaryId(null);
      setModalExistingNames([]);
    }
    setModalOpen(true);
  }

  async function handleCreateMember(e) {
    e.preventDefault();
    setFormError('');
    const digits = modalPhone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setFormError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!memberName.trim()) {
      setFormError('Member name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/dashboard/families', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: digits,
          primaryPatientId: modalPrimaryId,
          name: memberName.trim(),
          age: memberAge ? parseInt(memberAge, 10) : null,
          sex: memberSex || null,
          relationshipType: memberRel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Failed to add family member');
        return;
      }
      showToast?.(`${memberName.trim()} added to family`, 'success');
      setModalOpen(false);
      await loadFamilies(query, showAll);
    } catch {
      setFormError('Network error while adding family member');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            Family Accounts
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Connect multiple patients (e.g. parent &amp; children) to a single mobile number for visits and WhatsApp booking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAddModal(null)}
          className="h-9 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Add Family Member
        </button>
      </div>

      {/* Search + Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between bg-white dark:bg-gray-900 p-3 sm:p-3.5 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by mobile number or patient name..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setShowAll(false)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center ${
              !showAll
                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            Multi-Member
          </button>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center ${
              showAll
                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            All Numbers
          </button>
        </div>
      </div>

      {/* Family Groups Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-44 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse" />
          ))}
        </div>
      ) : families.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-10 text-center">
          <Users className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
            {query ? 'No matching patients or phone numbers found' : 'No multi-member families yet'}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto">
            {!showAll && !query
              ? 'Switch to "All Phone Numbers" or search a patient\'s mobile number to add their children or spouse.'
              : 'Click "Add Family Member" to connect a new patient to an existing mobile number.'}
          </p>
          {!showAll && !query && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-4 px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer"
            >
              Show All Phone Numbers
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {families.map(fam => (
            <div
              key={fam.phone}
              className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden flex flex-col"
            >
              <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-gray-50/70 dark:bg-gray-800/40 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Phone className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-mono text-xs sm:text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                    {formatPhone(fam.phone)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 shrink-0">
                    {fam.memberCount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openAddModal(fam)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {fam.members.map(m => {
                  const relLabel = m.isPrimary
                    ? 'Primary'
                    : (RELATIONSHIP_LABELS[m.relationshipToPrimary] || 'Family');
                  return (
                    <div
                      key={m.id}
                      className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2.5 hover:bg-gray-50/70 dark:hover:bg-gray-800/30 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-xs font-bold text-gray-700 dark:text-gray-300 shrink-0">
                          {(m.name || '?')[0].toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={`/dashboard/patients/${m.id}`}
                              className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                            >
                              {m.name}
                            </Link>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                              m.isPrimary
                                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                            }`}>
                              {relLabel}
                            </span>
                          </div>
                          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 truncate">
                            {m.age ? `${m.age} yrs` : 'Age —'}
                            {m.sex ? ` · ${m.sex}` : ''}
                            {` · ${m.visit_count || 0} visits`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Link
                          href={`/dashboard/visit?patientId=${m.id}`}
                          title="Start Visit"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] sm:text-xs font-medium bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                        >
                          <Stethoscope className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                          Visit
                        </Link>
                        <Link
                          href={`/dashboard/patients/${m.id}`}
                          title="View Profile"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Family Member Modal */}
      {modalOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/40 dark:bg-black/60 z-50 backdrop-blur-sm cursor-pointer"
            onClick={() => setModalOpen(false)}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto">
              <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800">
                <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-base">
                  Add Family Member
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleCreateMember} className="p-4 sm:p-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                    Shared Mobile Number *
                  </label>
                  <div className="flex items-center rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500/20">
                    <span className="px-3 text-sm font-mono text-gray-500 dark:text-gray-400 border-r border-gray-200 dark:border-gray-700">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={modalPhone}
                      onChange={e => setModalPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      className="w-full px-3 py-2.5 bg-transparent text-sm font-mono text-gray-900 dark:text-gray-100 focus:outline-none"
                      required
                    />
                  </div>
                  {modalExistingNames.length > 0 && (
                    <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-1">
                      Linking with: {modalExistingNames.join(', ')}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                    Member Name *
                  </label>
                  <input
                    type="text"
                    value={memberName}
                    onChange={e => setMemberName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    autoFocus
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Age</label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      value={memberAge}
                      onChange={e => setMemberAge(e.target.value)}
                      placeholder="10"
                      className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Sex</label>
                    <select
                      value={memberSex}
                      onChange={e => setMemberSex(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 focus:outline-none"
                    >
                      <option value="">—</option>
                      <option value="M">Male</option>
                      <option value="F">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Relation</label>
                    <select
                      value={memberRel}
                      onChange={e => setMemberRel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 focus:outline-none"
                    >
                      <option value="child">Child</option>
                      <option value="spouse">Spouse</option>
                      <option value="parent">Parent</option>
                      <option value="sibling">Sibling</option>
                      <option value="guardian">Guardian</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                {formError && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium">{formError}</p>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {saving ? 'Adding...' : 'Add to Family'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
