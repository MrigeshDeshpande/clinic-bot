import React from 'react';

export default function Findings({ toothDiagnoses = [], notes, onToothSelect }) {
  const groups = {};
  for (const entry of toothDiagnoses) {
    for (const d of (entry.diagnoses || [])) {
      if (!groups[d]) groups[d] = [];
      if (!groups[d].includes(entry.tooth)) groups[d].push(entry.tooth);
    }
  }
  const keys = Object.keys(groups);
  if (keys.length === 0 && !notes) return null;

  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl px-4 py-3.5">
      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Chart Findings</h3>

      <div className="space-y-3">
          {keys.map(diagnosis => (
            <div key={diagnosis}>
              <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">{diagnosis}</span>
              <div className="mt-0.5 ml-3 text-xs sm:text-sm text-gray-700 dark:text-gray-300 leading-5">
                {groups[diagnosis].map((tooth, i) => (
                  <React.Fragment key={tooth}>
                    {i > 0 && <span className="text-gray-300 dark:text-gray-600">, </span>}
                    <button type="button" onClick={() => onToothSelect?.(tooth)}
                      className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer">
                      {tooth}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>
          ))}
          {notes && (
            <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
              <span className="text-base leading-7 text-gray-600 dark:text-gray-300">{notes}</span>
            </div>
          )}
        </div>
    </div>
  );
}
