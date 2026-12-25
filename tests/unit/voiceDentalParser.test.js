import { describe, it, expect } from 'vitest';
import { parseDentalDictation } from '@/lib/voiceDentalParser';

describe('voiceDentalParser', () => {
  it('returns empty structure for blank input', () => {
    expect(parseDentalDictation('')).toEqual({ teeth: [], medicines: [], notes: '' });
  });

  it('parses FDI tooth, surfaces, diagnosis, severity, treatment, and Rx', () => {
    const res = parseDentalDictation(
      'Tooth 36 mesio occlusal caries severe plan RCT prescribe Augmentin 625 twice daily 5 days'
    );
    expect(res.teeth).toHaveLength(1);
    expect(res.teeth[0]).toMatchObject({
      tooth: 36,
      surface: 'MO',
      diagnoses: ['Caries'],
      severity: 'severe',
      treatment: 'RCT',
    });
    expect(res.medicines).toHaveLength(1);
    expect(res.medicines[0]).toMatchObject({
      name: 'Augmentin',
      dosage: '625mg',
      frequency: '1-0-1',
      duration: '5 days',
    });
  });

  it('parses multiple teeth and notes', () => {
    const res = parseDentalDictation(
      'Tooth 11 fractured incisal moderate plan crown tooth 46 missing note patient wants bridge next week'
    );
    expect(res.teeth).toHaveLength(2);
    expect(res.teeth[0]).toMatchObject({
      tooth: 11,
      surface: 'O',
      diagnoses: ['Fractured'],
      severity: 'moderate',
      treatment: 'Crown',
    });
    expect(res.teeth[1]).toMatchObject({
      tooth: 46,
      diagnoses: ['Missing'],
    });
    expect(res.notes).toBe('patient wants bridge next week');
  });

  it('ignores invalid FDI tooth numbers like 99', () => {
    const res = parseDentalDictation('Tooth 99 caries');
    expect(res.teeth).toHaveLength(0);
  });
});
