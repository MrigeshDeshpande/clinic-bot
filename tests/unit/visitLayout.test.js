import { describe, it, expect } from 'vitest';
import { DEFAULT_VISIT_LAYOUT, normalizeVisitLayout } from '../../src/lib/visitLayout';

describe('normalizeVisitLayout', () => {
  it('returns defaults when there is no saved layout', () => {
    expect(normalizeVisitLayout(undefined)).toEqual(DEFAULT_VISIT_LAYOUT);
    expect(normalizeVisitLayout(null)).toEqual(DEFAULT_VISIT_LAYOUT);
    expect(normalizeVisitLayout('not json')).toEqual(DEFAULT_VISIT_LAYOUT);
  });

  it('repairs a partial layout that is missing rightColumn', () => {
    const layout = normalizeVisitLayout({
      leftColumn: [{ id: 'chiefComplaint', enabled: false }],
    });
    expect(layout.leftColumn[0]).toMatchObject({ id: 'chiefComplaint', enabled: false });
    expect(layout.rightColumn).toEqual(DEFAULT_VISIT_LAYOUT.rightColumn);
  });

  it('parses a layout stored as a JSON string', () => {
    const saved = {
      leftColumn: [{ id: 'toothChart', enabled: false }],
      rightColumn: [{ id: 'attachments', enabled: false }],
    };
    expect(normalizeVisitLayout(JSON.stringify(saved))).toEqual({
      leftColumn: expect.arrayContaining([expect.objectContaining({ id: 'toothChart', enabled: false })]),
      rightColumn: expect.arrayContaining([expect.objectContaining({ id: 'attachments', enabled: false })]),
    });
  });

  it('drops unknown ids and appends missing defaults', () => {
    const layout = normalizeVisitLayout({
      leftColumn: [
        { id: 'obsoleteSection', enabled: true },
        { id: 'findings', enabled: false },
      ],
      rightColumn: [],
    });
    expect(layout.leftColumn.some(i => i.id === 'obsoleteSection')).toBe(false);
    expect(layout.leftColumn.find(i => i.id === 'findings').enabled).toBe(false);
    expect([...layout.leftColumn.map(i => i.id)].sort()).toEqual(
      [...DEFAULT_VISIT_LAYOUT.leftColumn.map(i => i.id)].sort()
    );
    expect(layout.rightColumn).toEqual(DEFAULT_VISIT_LAYOUT.rightColumn);
  });

  it('does not mutate defaults or saved item objects', () => {
    const saved = { leftColumn: [{ id: 'findings', enabled: false }], rightColumn: [] };
    const snapshot = JSON.stringify(saved);
    const layout = normalizeVisitLayout(saved);
    layout.leftColumn[0].enabled = true;
    expect(JSON.stringify(saved)).toBe(snapshot);
    expect(DEFAULT_VISIT_LAYOUT.leftColumn.find(i => i.id === 'findings').enabled).toBe(true);
  });
});
