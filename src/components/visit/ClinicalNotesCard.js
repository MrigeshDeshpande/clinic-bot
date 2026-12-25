import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function ClinicalNotesCard({ clinicalNotesProps }) {
  const {
    patientProfile,
    form,
    setForm
  } = clinicalNotesProps;

  const [open, setOpen] = useState(Boolean(form?.generalExamination || form?.extraOralExamination));

  if (!patientProfile) return null;

  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full px-4 py-2.5 flex items-center justify-between text-left cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-xl transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300">
          {open ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}
          Detailed Exam (General &amp; Extra-Oral)
        </span>
        <span className="text-[11px] text-gray-400 dark:text-gray-500">{open ? 'Hide' : 'Optional'}</span>
      </button>
      {open && (
        <div className="px-4 pb-3.5 pt-1 space-y-2.5 border-t border-gray-100 dark:border-gray-800">
          <div>
            <textarea value={form.generalExamination} onChange={e => setForm(f => ({ ...f, generalExamination: e.target.value }))}
              rows={2} className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-none placeholder-gray-400"
              placeholder="General Examination — e.g. Pallor, anemia, vitals stable" />
          </div>
          <div>
            <textarea value={form.extraOralExamination} onChange={e => setForm(f => ({ ...f, extraOralExamination: e.target.value }))}
              rows={2} className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-none placeholder-gray-400"
              placeholder="Extra-Oral Examination — e.g. Swelling, lymphadenopathy" />
          </div>
        </div>
      )}
    </div>
  );
}
