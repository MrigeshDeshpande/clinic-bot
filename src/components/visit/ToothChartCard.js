import React from 'react';
import Link from 'next/link';
import ToothGrid, { QUICK_DIAG } from '@/components/ToothGrid';

export default function ToothChartCard({ toothChartProps }) {
  const {
    diagnosisOptions = [],
    form,
    stableSetSelectedTooth,
    selectedTooth,
    handleQuickDiagnosis,
    handleToothEntryUpdate,
    appointmentId,
    appointmentMeta,
  } = toothChartProps;

  // The chart is the core clinical surface — never hide it because settings are empty/slow.
  const options = diagnosisOptions.length > 0 ? diagnosisOptions : QUICK_DIAG;

  return (
    <div>
      {diagnosisOptions.length === 0 && (
        <p className="text-[11px] leading-4 text-gray-400 dark:text-gray-500 mb-2">
          Using quick diagnoses. Add your own in{' '}
          <Link href="/dashboard/settings" className="underline underline-offset-2 hover:text-gray-600 dark:hover:text-gray-300">
            Settings
          </Link>.
        </p>
      )}
      <ToothGrid
        toothData={form.toothDiagnoses}
        onToothSelect={stableSetSelectedTooth}
        selectedTooth={selectedTooth}
        diagnosisOptions={options}
        onQuickDiagnosis={handleQuickDiagnosis}
        onToothEntryUpdate={handleToothEntryUpdate}
        loading={appointmentId && !appointmentMeta && !form.toothDiagnoses.length}
      />
    </div>
  );
}
