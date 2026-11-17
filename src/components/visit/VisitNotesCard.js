'use client';
import React from 'react';

export default function VisitNotesCard({ value = '', onChange }) {
  return (
    <div className="mt-4 border-t border-gray-200 dark:border-gray-700 pt-3">
      <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <label htmlFor="visit-notes" className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          Clinical Notes
        </label>
        <span className="text-[11px] text-gray-400 dark:text-gray-500">Findings, observations, follow-up context</span>
      </div>
      <textarea
        id="visit-notes"
        value={value}
        onChange={e => onChange?.(e.target.value)}
        rows={4}
        className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm leading-6 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:focus:ring-emerald-800 focus:border-emerald-400 dark:focus:border-emerald-600 transition-all resize-y placeholder-gray-400"
        placeholder="e.g. Pain in 26 since 4 days, worsens with cold. No swelling."
      />
    </div>
  );
}
