import React from 'react';
import { FileText } from 'lucide-react';

export default function DiagnosisCard({ diagnosisProps }) {
  const { form, setForm } = diagnosisProps;

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3.5 sm:p-5">
      <div className="flex items-center gap-2 mb-2.5">
        <FileText className="w-4 h-4 text-gray-500 dark:text-gray-400" />
        <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm sm:text-base">Diagnosis / Observations</h2>
      </div>
      <textarea value={form.diagnosis} onChange={e => setForm(f => ({ ...f, diagnosis: e.target.value }))}
        rows={3} className="w-full px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-none"
        placeholder="Describe the diagnosis, observations, and any clinical notes..." />
    </div>
  );
}
