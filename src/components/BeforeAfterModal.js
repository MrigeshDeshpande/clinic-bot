'use client';

import { useState } from 'react';
import { X, Columns2, SlidersHorizontal } from 'lucide-react';

function signedUrl(key) {
  return `/api/dashboard/media/signed?key=${encodeURIComponent(key)}`;
}

function formatDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(d).slice(0, 10);
  }
}

export default function BeforeAfterModal({ photos = [], patientName = '', initialBeforeKey = '', initialAfterKey = '', onClose }) {
  const preOpDefault = photos.find(p => p.clinical_tag === 'pre_op') || photos[photos.length - 1] || photos[0];
  const postOpDefault = photos.find(p => p.clinical_tag === 'post_op' && p.r2_key !== preOpDefault?.r2_key) || photos[0];

  const [beforeKey, setBeforeKey] = useState(initialBeforeKey || preOpDefault?.r2_key || '');
  const [afterKey, setAfterKey] = useState(initialAfterKey || postOpDefault?.r2_key || '');
  const [viewMode, setViewMode] = useState('slider'); // 'slider' | 'side'
  const [sliderPos, setSliderPos] = useState(50);

  if (!photos || photos.length === 0) return null;

  const beforeItem = photos.find(p => p.r2_key === beforeKey) || photos[0];
  const afterItem = photos.find(p => p.r2_key === afterKey) || photos[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
              Before &amp; After Comparison {patientName ? `· ${patientName}` : ''}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Compare pre-op and post-op intraoral or smile photos
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
              <button
                type="button"
                onClick={() => setViewMode('slider')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'slider' ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Slider
              </button>
              <button
                type="button"
                onClick={() => setViewMode('side')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'side' ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Side-by-Side
              </button>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selectors */}
        <div className="px-5 py-2.5 bg-gray-50 dark:bg-gray-800/40 border-b border-gray-100 dark:border-gray-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 shrink-0">
              BEFORE
            </span>
            <select
              value={beforeItem?.r2_key || ''}
              onChange={e => setBeforeKey(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200"
            >
              {photos.map((p, idx) => (
                <option key={p.r2_key} value={p.r2_key}>
                  {p.clinical_tag === 'pre_op' ? '[Pre-Op] ' : p.clinical_tag === 'post_op' ? '[Post-Op] ' : ''}
                  {formatDate(p.appointment_date || p.created_at) || `Photo ${idx + 1}`}
                  {p.treatment ? ` — ${p.treatment}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 shrink-0">
              AFTER
            </span>
            <select
              value={afterItem?.r2_key || ''}
              onChange={e => setAfterKey(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200"
            >
              {photos.map((p, idx) => (
                <option key={p.r2_key} value={p.r2_key}>
                  {p.clinical_tag === 'post_op' ? '[Post-Op] ' : p.clinical_tag === 'pre_op' ? '[Pre-Op] ' : ''}
                  {formatDate(p.appointment_date || p.created_at) || `Photo ${idx + 1}`}
                  {p.treatment ? ` — ${p.treatment}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Viewer */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-gray-950/90">
          {viewMode === 'slider' ? (
            <div className="w-full max-w-2xl space-y-3">
              <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-black select-none">
                {/* After (base) */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signedUrl(afterItem.r2_key)}
                  alt="After"
                  className="absolute inset-0 w-full h-full object-contain"
                />
                {/* Before (clipped) */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={signedUrl(beforeItem.r2_key)}
                    alt="Before"
                    className="w-full h-full object-contain"
                  />
                </div>
                {/* Divider line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-white text-gray-900 shadow-lg flex items-center justify-center text-xs font-bold">
                    ↔
                  </div>
                </div>
                <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/60 text-amber-300 text-[11px] font-bold">
                  BEFORE
                </span>
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/60 text-emerald-300 text-[11px] font-bold">
                  AFTER
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={sliderPos}
                onChange={e => setSliderPos(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
              <div className="bg-black rounded-xl overflow-hidden border border-gray-800 flex flex-col">
                <div className="px-3 py-1.5 bg-amber-950/60 text-amber-300 text-xs font-bold flex items-center justify-between">
                  <span>BEFORE</span>
                  <span className="font-normal text-[11px]">{formatDate(beforeItem.appointment_date || beforeItem.created_at)}</span>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={signedUrl(beforeItem.r2_key)} alt="Before" className="w-full h-72 object-contain" />
              </div>
              <div className="bg-black rounded-xl overflow-hidden border border-gray-800 flex flex-col">
                <div className="px-3 py-1.5 bg-emerald-950/60 text-emerald-300 text-xs font-bold flex items-center justify-between">
                  <span>AFTER</span>
                  <span className="font-normal text-[11px]">{formatDate(afterItem.appointment_date || afterItem.created_at)}</span>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={signedUrl(afterItem.r2_key)} alt="After" className="w-full h-72 object-contain" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
