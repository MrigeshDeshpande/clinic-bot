// Canonical visit-layout defaults and normalizer shared by Settings and Visit page.
// Saved layouts may be stale (old section ids), partial (missing a column), or
// stored as a JSON string. Always rebuild from defaults before rendering.
export const DEFAULT_VISIT_LAYOUT = {
  leftColumn: [
    { id: 'chiefComplaint', label: 'Chief Complaint', enabled: true },
    { id: 'medicalHistory', label: 'Medical / Dental History', enabled: true },
    { id: 'toothChart', label: 'Tooth Chart', enabled: true },
    { id: 'perToothEditor', label: 'Per-Tooth Editor', enabled: true },
    { id: 'findings', label: 'Findings', enabled: true },
    { id: 'overallDiagnosis', label: 'Overall Diagnosis', enabled: true },
    { id: 'treatmentPlan', label: 'Treatment Plan', enabled: true },
    { id: 'examination', label: 'Examination', enabled: true },
    { id: 'prescription', label: 'Prescription', enabled: true },
    { id: 'advice', label: 'Advice', enabled: true },
    { id: 'visitSummary', label: 'Visit Summary', enabled: true },
  ],
  rightColumn: [
    { id: 'attachments', label: 'Attachments', enabled: true },
    { id: 'contextSidebar', label: 'Context Sidebar', enabled: true },
  ],
};

export function normalizeVisitLayout(raw, defaults = DEFAULT_VISIT_LAYOUT) {
  let value = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { value = null; }
  }
  const saved = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  function normalizeColumn(column) {
    const template = Array.isArray(defaults[column]) ? defaults[column] : [];
    const defaultItems = template.map(item => ({ ...item }));
    const byId = new Map(defaultItems.map(item => [item.id, item]));
    const savedItems = Array.isArray(saved[column]) ? saved[column] : null;
    if (!savedItems) return defaultItems;

    const result = [];
    for (const item of savedItems) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
      const base = byId.get(item.id);
      if (!base) continue; // ignore obsolete/unknown section ids
      result.push({
        ...base,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : base.enabled,
      });
      byId.delete(item.id);
    }
    for (const item of defaultItems) {
      if (byId.has(item.id)) result.push(item);
    }
    return result;
  }

  return { leftColumn: normalizeColumn('leftColumn'), rightColumn: normalizeColumn('rightColumn') };
}
