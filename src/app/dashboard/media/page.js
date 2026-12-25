'use client';

import { useState, useEffect, useCallback, useMemo, useContext } from 'react';
import Link from 'next/link';
import { Image as ImageIcon, FileText, Mic, File, Search, ExternalLink, Calendar, User, Users, LayoutGrid, Columns2, X } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';
import BeforeAfterModal from '@/components/BeforeAfterModal';

const TYPE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'photo', label: 'Photos' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'audio', label: 'Audio' },
  { id: 'file', label: 'Files' },
];

const SOURCE_LABELS = {
  whatsapp: { label: 'WhatsApp', cls: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' },
  dashboard: { label: 'Dashboard', cls: 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' },
  prescription: { label: 'Prescription', cls: 'bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300' },
  compiled: { label: 'Visit Summary', cls: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' },
};

function signedUrl(key) {
  return `/api/dashboard/media/signed?key=${encodeURIComponent(key)}`;
}

function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(d).slice(0, 10);
  }
}

export default function MediaHubPage() {
  const { showToast } = useContext(ToastContext);
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [groupByPatient, setGroupByPatient] = useState(true);
  const [lightboxItem, setLightboxItem] = useState(null);
  const [compareGroup, setCompareGroup] = useState(null);

  const groupedPatients = useMemo(() => {
    const map = new Map();
    for (const item of media) {
      const key = item.patient_id || `unknown:${item.patient_name || 'Unknown'}:${item.patient_phone || ''}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          patient_id: item.patient_id,
          patient_name: item.patient_name || 'Unknown',
          patient_phone: item.patient_phone || '',
          items: [],
        });
      }
      map.get(key).items.push(item);
    }
    return Array.from(map.values());
  }, [media]);

  async function toggleClinicalTag(item, nextTag) {
    try {
      const res = await fetch('/api/dashboard/media', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, r2Key: item.r2_key, clinicalTag: nextTag }),
      });
      if (res.ok) {
        setMedia(prev => prev.map(m => (m.id === item.id ? { ...m, clinical_tag: nextTag } : m)));
        showToast?.(nextTag ? `Tagged as ${nextTag === 'pre_op' ? 'Pre-Op' : 'Post-Op'}` : 'Tag cleared', 'success');
      }
    } catch {
      showToast?.('Failed to update tag', 'error');
    }
  }

  const loadMedia = useCallback(async (q, type, source) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (type !== 'all') params.set('type', type);
      if (source !== 'all') params.set('source', source);
      const res = await fetch(`/api/dashboard/media?${params.toString()}`);
      const data = await res.json();
      setMedia(data.media || []);
    } catch {
      showToast?.('Failed to load shared media', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMedia(query, typeFilter, sourceFilter);
    }, query ? 250 : 0);
    return () => clearTimeout(t);
  }, [query, typeFilter, sourceFilter, loadMedia]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2.5">
          <ImageIcon className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          Shared Media
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          All photos, X-rays, prescriptions, and visit documents shared across patients and WhatsApp.
        </p>
        {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by patient name, phone, or treatment..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setGroupByPatient(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                groupByPatient
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              By Patient
            </button>
            <button
              type="button"
              onClick={() => setGroupByPatient(false)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                !groupByPatient
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              All Grid
            </button>
          </div>

          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
            {TYPE_TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
            {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>

          <select
            value={sourceFilter}
            onChange={e => setSourceFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 focus:outline-none"
          >
            <option value="all">All Sources</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="dashboard">Dashboard Upload</option>
            <option value="prescription">Prescriptions</option>
            <option value="compiled">Visit Summaries</option>
          </select>
          {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
        {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>

      {/* Media Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
            <div key={i} className="h-64 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse" />
          ))}
          {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
      ) : media.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-12 text-center">
          <ImageIcon className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">No shared media found</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Photos, X-rays, prescriptions, and WhatsApp attachments will appear here automatically.
          </p>
          {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
      ) : groupByPatient ? (
        <div className="space-y-4">
          {groupedPatients.map(group => {
            const groupPhotos = group.items.filter(i => i.media_type === 'photo');
            return (
              <div
                key={group.key}
                className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden"
              >
                <div className="px-4 py-3 bg-gray-50/70 dark:bg-gray-800/40 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold shrink-0">
                      {(group.patient_name || '?')[0].toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {group.patient_id ? (
                          <Link
                            href={`/dashboard/patients/${group.patient_id}`}
                            className="text-sm font-bold text-gray-900 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                          >
                            {group.patient_name}
                          </Link>
                        ) : (
                          <span className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                            {group.patient_name}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                          {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      {group.patient_phone && (
                        <p className="text-xs font-mono text-gray-400 dark:text-gray-500">{group.patient_phone}</p>
                      )}
                    </div>
                  </div>
                  {groupPhotos.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setCompareGroup({ patientName: group.patient_name, photos: groupPhotos })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                      Compare Before / After
                    </button>
                  )}
                </div>

                <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {group.items.map(item => {
                    const url = signedUrl(item.r2_key);
                    const srcBadge = SOURCE_LABELS[item.source] || { label: item.source, cls: 'bg-gray-100 text-gray-700' };
                    return (
                      <div key={item.id} className="rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden bg-gray-50 dark:bg-gray-800/40 flex flex-col">
                        <div
                          onClick={() => (item.media_type === 'photo' ? setLightboxItem(item) : window.open(url, '_blank'))}
                          className="h-28 bg-gray-100 dark:bg-gray-800 relative flex items-center justify-center overflow-hidden cursor-pointer group"
                        >
                          {item.media_type === 'photo' ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={url} alt={item.patient_name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />
                          ) : item.media_type === 'pdf' ? (
                            <FileText className="w-8 h-8 text-red-500" />
                          ) : item.media_type === 'audio' ? (
                            <Mic className="w-8 h-8 text-violet-500" />
                          ) : (
                            <File className="w-8 h-8 text-gray-400" />
                          )}
                          <span className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-semibold ${srcBadge.cls}`}>
                            {srcBadge.label}
                          </span>
                          {item.clinical_tag && (
                            <span className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              item.clinical_tag === 'pre_op' ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white'
                            }`}>
                              {item.clinical_tag === 'pre_op' ? 'PRE-OP' : 'POST-OP'}
                            </span>
                          )}
                        </div>
                        <div className="p-2 flex items-center justify-between gap-1 text-[10px] text-gray-500 dark:text-gray-400">
                          <span className="truncate">{formatDate(item.appointment_date || item.created_at)}</span>
                          {item.media_type === 'photo' && !String(item.id).startsWith('chit-') && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = item.clinical_tag === 'pre_op' ? 'post_op' : item.clinical_tag === 'post_op' ? null : 'pre_op';
                                toggleClinicalTag(item, next);
                              }}
                              title="Cycle Pre-Op / Post-Op tag"
                              className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 font-semibold hover:border-blue-400 cursor-pointer shrink-0"
                            >
                              {item.clinical_tag === 'pre_op' ? 'Pre' : item.clinical_tag === 'post_op' ? 'Post' : '+Tag'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {media.map(item => {
            const url = signedUrl(item.r2_key);
            const srcBadge = SOURCE_LABELS[item.source] || { label: item.source, cls: 'bg-gray-100 text-gray-700' };
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden flex flex-col hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                {/* Preview */}
                <div
                  onClick={() => (item.media_type === 'photo' ? setLightboxItem(item) : window.open(url, '_blank'))}
                  className="h-40 bg-gray-100 dark:bg-gray-800/70 relative flex items-center justify-center overflow-hidden cursor-pointer group"
                >
                  {item.media_type === 'photo' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={url}
                      alt={item.patient_name || 'Shared photo'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : item.media_type === 'pdf' ? (
                    <div className="flex flex-col items-center gap-2 text-red-500 dark:text-red-400">
                      <FileText className="w-10 h-10" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider">PDF Document</span>
                      {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
                  ) : item.media_type === 'audio' ? (
                    <div className="flex flex-col items-center gap-2 text-violet-500 dark:text-violet-400">
                      <Mic className="w-10 h-10" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider">Voice Note</span>
                      {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-gray-500 dark:text-gray-400">
                      <File className="w-10 h-10" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider">Attachment</span>
                      {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
                  )}

                  <span className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${srcBadge.cls}`}>
                    {srcBadge.label}
                  </span>
                  {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>

                {/* Details */}
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      {item.patient_id ? (
                        <Link
                          href={`/dashboard/patients/${item.patient_id}`}
                          className="text-sm font-semibold text-gray-900 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 truncate flex items-center gap-1.5"
                        >
                          <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate">{item.patient_name}</span>
                        </Link>
                      ) : (
                        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {item.patient_name}
                        </span>
                      )}
                      {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
                    {item.patient_phone && (
                      <p className="text-xs font-mono text-gray-400 dark:text-gray-500">
                        {item.patient_phone}
                      </p>
                    )}
                    {item.treatment && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 truncate">
                        {item.treatment}
                      </p>
                    )}
                    {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>

                  <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-[11px] text-gray-400 dark:text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatDate(item.appointment_date || item.created_at)}
                    </span>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
                  {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
                {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
            );
          })}
          {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
      )}

      {/* Photo Lightbox */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] w-full flex flex-col items-center" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              className="absolute -top-10 right-0 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={signedUrl(lightboxItem.r2_key)}
              alt={lightboxItem.patient_name || 'Media preview'}
              className="max-h-[80vh] w-auto rounded-xl shadow-2xl object-contain"
            />
            <div className="mt-3 text-center text-white text-sm">
              <span className="font-semibold">{lightboxItem.patient_name}</span>
              {lightboxItem.treatment ? ` · ${lightboxItem.treatment}` : ''}
              {' · '}
              <span className="text-gray-300">{formatDate(lightboxItem.appointment_date || lightboxItem.created_at)}</span>
              {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
            {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
          {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
      )}
      {/* Before / After Comparison Modal */}
      {compareGroup && (
        <BeforeAfterModal
          photos={compareGroup.photos}
          patientName={compareGroup.patientName}
          onClose={() => setCompareGroup(null)}
        />
      )}
    </div>
  );
}
