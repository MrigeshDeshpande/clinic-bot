import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function ProvisionalDiagnosisCard({ diagnosisOptions = [], selectedDiagnoses = [], diagnosisNotes = '', onToggleDiagnosis, onNotesChange, showNotes = true }) {
  const [open, setOpen] = useState(selectedDiagnoses.length > 0 || Boolean(diagnosisNotes));
  if (diagnosisOptions.length === 0) return null;

  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full px-4 py-2.5 flex items-center justify-between text-left cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-xl transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300">
          {open ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}
          Quick Diagnosis Tags
          {selectedDiagnoses.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[11px]">
              {selectedDiagnoses.length}
            </span>
          )}
        </span>
        <span className="text-[11px] text-gray-400 dark:text-gray-500">{open ? 'Hide' : 'Optional'}</span>
      </button>
      {open && (
        <div className="px-4 pb-3.5 pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {diagnosisOptions.map(item => {
              const isSelected = selectedDiagnoses.includes(item);
              return (
                <button key={item} type="button" onClick={() => onToggleDiagnosis(item)}
                  className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[11px] sm:text-xs font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-900/40 border-blue-400 dark:border-blue-600 text-blue-800 dark:text-blue-200'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-blue-300 dark:hover:border-blue-600'
                  }`}>
                  {item}
                  {isSelected && <span className="ml-1.5 text-blue-600 dark:text-blue-400">✓</span>}
                </button>
              );
            })}
          </div>
          {showNotes && (
            <textarea value={diagnosisNotes} onChange={e => onNotesChange?.(e.target.value)}
              rows={2} className="w-full px-3 py-2 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-none placeholder-gray-400"
              placeholder="Notes — e.g. Associated with 46 and 47 root apex..." />
          )}
        </div>
      )}
    </div>
  );
}
