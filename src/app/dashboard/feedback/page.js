'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Star, Search, Trash2, Edit3, X, MessageSquare, Phone, Calendar, ChevronRight, Loader2 } from 'lucide-react';
import { fetchCached, invalidateFetchCache } from '@/lib/clientFetchCache';
import { RATING_CATEGORIES, safeAvg } from '@/lib/constants';

function StarBar({ avg, size = 'sm' }) {
  const n = Math.round(Number(avg) || 0);
  const sizeClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-5 h-5';
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <svg key={i} className={`${sizeClass} ${i <= n ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'}`} fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

function StarRating({ value, onChange, size = 'sm' }) {
  const sizeClass = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const containerClass = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          onClick={() => onChange?.(value === star ? 0 : star)}
          className={`${containerClass} flex items-center justify-center rounded-sm transition-all hover:scale-110 active:scale-90 ${
            value >= star ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'
          }`}
        >
          <svg className={sizeClass} fill="currentColor" viewBox="0 0 20 20">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        </button>
      ))}
    </div>
  );
}

function ReviewEditPanel({ review, onClose, onSaved, onDeleted }) {
  const [ratings, setRatings] = useState(review?.ratings || {});
  const [notes, setNotes] = useState(review?.notes || '');
  const [saving, setSaving] = useState(false);
  const [savingDelete, setSavingDelete] = useState(false);

  const handleSave = async () => {
    if (!review?.id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/dashboard/patient-reviews/${review.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ratings, notes }),
      });
      if (res.ok) {
        onSaved?.();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!review?.id) return;
    setSavingDelete(true);
    try {
      const res = await fetch(`/api/dashboard/patient-reviews/${review.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onDeleted?.(review.id);
      }
    } finally {
      setSavingDelete(false);
    }
  };
  const avgRating = safeAvg(ratings);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white dark:bg-gray-900 shadow-2xl border-l border-gray-200 dark:border-gray-800 overflow-y-auto animate-slide-in-right">
        <div className="sticky top-0 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">Edit Review</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">{review?.patient_name}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
            <Calendar className="w-4 h-4" />
            <span>{review?.appointment_date ? new Date(review.appointment_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}</span>
            {review?.treatment && (
              <>
                <ChevronRight className="w-3 h-3" />
                <span className="text-gray-700 dark:text-gray-300 font-medium">{review.treatment}</span>
              </>
            )}
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 text-center">
            <div className="flex justify-center mb-1">
              <StarBar avg={avgRating} size="md" />
            </div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{avgRating > 0 ? avgRating.toFixed(1) + ' / 5' : 'Not rated'}</p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Ratings</p>
            {RATING_CATEGORIES.map(cat => (
              <div key={cat.key} className="flex items-center justify-between gap-3">
                <span className="text-xs text-gray-600 dark:text-gray-400 min-w-[140px]">{cat.label}</span>
                <StarRating value={ratings[cat.key] || 0} onChange={v => setRatings(prev => ({ ...prev, [cat.key]: v }))} />
                <span className="text-xs font-medium text-gray-400 dark:text-gray-500 min-w-[20px] text-right">{ratings[cat.key] || 0}/5</span>
              </div>
            ))}
          </div>

          <div>
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Notes</p>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Doctor's notes about this patient visit..."
              rows={4}
              className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-3 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 px-4 py-2.5 text-sm font-medium bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white rounded-xl transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              onClick={handleDelete}
              disabled={savingDelete}
              className="px-4 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-50 rounded-xl transition-all active:scale-95 flex items-center gap-2"
            >
              {savingDelete ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PatientReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedReview, setSelectedReview] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'notes' | 'high'
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const debounceRef = useRef(null);
  const router = useRouter();

  const loadReviews = useCallback(async (q = '') => {
    invalidateFetchCache('patient-reviews');
    setLoading(true);
    try {
      const params = q ? `?q=${encodeURIComponent(q)}&limit=50` : '?limit=50';
      const data = await fetchCached(`/api/dashboard/patient-reviews${params}`, {}, 30_000);
      setReviews(data?.reviews || []);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleSearch = value => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => loadReviews(value), 400);
  };

  const refreshList = () => {
    setSelectedReview(null);
    loadReviews(search);
  };

  const removeFromList = id => {
    setSelectedReview(null);
    setReviews(prev => prev.filter(r => r.id !== id));
  };

  const avgRatings = ratings => {
    const avg = safeAvg(ratings);
    return avg > 0 ? avg.toFixed(1) : '-';
  };

  return (
    <div className="animate-fade-in space-y-6 pb-10">
      <div className="border-b border-gray-200 dark:border-gray-800 pb-5">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">Patient Reviews</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Doctor&apos;s ratings and notes for patient visits</p>
      </div>

      {/* Segmented Tabs + Search */}
      {(() => {
        const withNotes = reviews.filter(r => r.notes);
        const highRated = reviews.filter(r => Number(avgRatings(r.ratings)) >= 4);
        const filteredReviews = activeTab === 'notes' ? withNotes : activeTab === 'high' ? highRated : reviews;
        const totalPages = Math.max(1, Math.ceil(filteredReviews.length / PAGE_SIZE));
        const safePage = Math.min(page, totalPages);
        const pagedReviews = filteredReviews.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

        return (
          <>
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
              {[
                { id: 'all', label: 'All Reviews', count: reviews.length },
                { id: 'notes', label: 'With Notes', count: withNotes.length },
                { id: 'high', label: '4+ Rated', count: highRated.length },
              ].map(tab => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { setActiveTab(tab.id); setPage(1); }}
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

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={e => { handleSearch(e.target.value); setPage(1); }}
                placeholder="Search by patient name or phone..."
                className="w-full h-10 pl-10 pr-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
              />
            </div>

            {/* Reviews Table */}
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
              {loading ? (
                <div className="space-y-4 p-6 animate-pulse">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="flex items-center gap-4">
                      <div className="shimmer h-5 w-32 rounded" />
                      <div className="shimmer h-5 w-24 rounded" />
                      <div className="shimmer h-5 w-20 rounded" />
                      <div className="shimmer h-5 flex-1 rounded" />
                      <div className="shimmer h-5 w-16 rounded" />
                    </div>
                  ))}
                </div>
              ) : pagedReviews.length === 0 ? (
                <div className="p-12 text-center">
                  <Star className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
                  <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">No patient reviews found</p>
                  <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">Reviews appear here after you rate a patient during visit logging</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-50 dark:divide-gray-800">
                  {pagedReviews.map(review => {
                    const avg = avgRatings(review.ratings);
                    return (
                      <div
                        key={review.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 sm:px-5 py-3.5 sm:py-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer group"
                        onClick={() => setSelectedReview(review)}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{review.patient_name}</p>
                            <span className="text-xs text-gray-400">•</span>
                            <span className="text-xs text-gray-400 truncate">{review.patient_phone}</span>
                          </div>
                          {review.notes && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate max-w-md">{review.notes}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          {avg !== '-' && (
                            <div className="flex items-center gap-1.5">
                              <StarBar avg={avg} size="sm" />
                              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{avg}</span>
                            </div>
                          )}
                          <span className="text-xs text-gray-400 dark:text-gray-500 min-w-[60px] text-right">
                            {review.appointment_date
                              ? new Date(review.appointment_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                              : '-'}
                          </span>
                          <ChevronRight className="w-4 h-4 text-gray-300 dark:text-gray-600 group-hover:text-gray-500 transition-colors" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="h-8 px-3 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 cursor-pointer"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="h-8 px-3 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 cursor-pointer"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* Edit Panel */}
      {selectedReview && (
        <ReviewEditPanel
          review={selectedReview}
          onClose={() => setSelectedReview(null)}
          onSaved={refreshList}
          onDeleted={removeFromList}
        />
      )}
    </div>
  );
}
