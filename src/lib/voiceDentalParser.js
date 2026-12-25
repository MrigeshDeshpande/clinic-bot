/**
 * Deterministic clinical parser for hands-free dental voice dictation.
 * Extracts FDI tooth entries, surfaces, diagnoses, severity, treatment plans,
 * medicines, and clinical notes from spoken text.
 */

const VALID_FDI_TEETH = new Set([
  11, 12, 13, 14, 15, 16, 17, 18,
  21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48,
]);

const SURFACE_MAP = [
  { regex: /\bmesio[- ]?occlusal\b|\bmo\b/i, codes: ['M', 'O'] },
  { regex: /\bdisto[- ]?occlusal\b|\bdo\b/i, codes: ['D', 'O'] },
  { regex: /\bmod\b|\bmesio[- ]?occluso[- ]?distal\b/i, codes: ['M', 'O', 'D'] },
  { regex: /\bocclusal\b|\bincisal\b/i, codes: ['O'] },
  { regex: /\bmesial\b/i, codes: ['M'] },
  { regex: /\bdistal\b/i, codes: ['D'] },
  { regex: /\bbuccal\b|\blabial\b/i, codes: ['B'] },
  { regex: /\blingual\b|\bpalatal\b/i, codes: ['L'] },
];

const DIAGNOSIS_KEYWORDS = [
  { regex: /\bdeep caries\b|\bcaries\b|\bdecay\b|\bcavity\b/i, label: 'Caries' },
  { regex: /\bpulpitis\b/i, label: 'Pulpitis' },
  { regex: /\babscess\b|\bswelling\b/i, label: 'Abscess' },
  { regex: /\bpocket\b|\bperiodont/i, label: 'Pocket' },
  { regex: /\bmobility\b|\bmobile\b|\bloose\b/i, label: 'Mobility' },
  { regex: /\bfractured?\b|\bbroken\b|\bchipped\b/i, label: 'Fractured' },
  { regex: /\bmissing\b/i, label: 'Missing' },
  { regex: /\bimpacted\b/i, label: 'Impacted' },
  { regex: /\bcalculus\b|\btartar\b|\bstains?\b/i, label: 'Calculus' },
  { regex: /\bsensitivity\b|\bsensitive\b/i, label: 'Sensitivity' },
];

const TREATMENT_KEYWORDS = [
  { regex: /\brct\b|\broot canal\b/i, label: 'RCT' },
  { regex: /\bextraction\b|\bextract\b|\bremove tooth\b/i, label: 'Extraction' },
  { regex: /\bcrown\b|\bcap\b|\bzirconia\b|\bpfm\b/i, label: 'Crown' },
  { regex: /\bfilling\b|\brestoration\b|\bcomposite\b|\bgic\b/i, label: 'Filling' },
  { regex: /\bscaling\b|\bcleaning\b|\bpolishing\b/i, label: 'Scaling' },
  { regex: /\bimplant\b/i, label: 'Implant' },
  { regex: /\bbridge\b/i, label: 'Bridge' },
  { regex: /\bdenture\b/i, label: 'Denture' },
  { regex: /\bmedication\b|\bmedicines only\b/i, label: 'Medication' },
];

const DRUG_PATTERNS = [
  { regex: /\baugmentin(?:\s*\d+)?\b/i, name: 'Augmentin', defaultDosage: '625mg' },
  { regex: /\bamoxicillin(?:\s*\d+)?\b/i, name: 'Amoxicillin', defaultDosage: '500mg' },
  { regex: /\bmetronidazole(?:\s*\d+)?\b|\bmetrogyl(?:\s*\d+)?\b/i, name: 'Metronidazole', defaultDosage: '400mg' },
  { regex: /\bketorol(?:\s*dt)?\b/i, name: 'Ketorol DT', defaultDosage: '10mg' },
  { regex: /\bibuprofen(?:\s*\d+)?\b|\bbrufen(?:\s*\d+)?\b/i, name: 'Ibuprofen', defaultDosage: '400mg' },
  { regex: /\bparacetamol(?:\s*\d+)?\b|\bdolo(?:\s*\d+)?\b/i, name: 'Paracetamol', defaultDosage: '650mg' },
  { regex: /\bzerodol(?:\s*sp|\s*p)?\b/i, name: 'Zerodol-SP', defaultDosage: '' },
  { regex: /\baceclofenac\b/i, name: 'Aceclofenac', defaultDosage: '100mg' },
  { regex: /\bpantoprazole\b|\bpan[- ]?d\b|\bpan\s*40\b/i, name: 'Pan-D', defaultDosage: '' },
  { regex: /\bchlorhexidine\b|\bhexidine\b/i, name: 'Chlorhexidine Mouthwash', defaultDosage: '' },
  { regex: /\bbetadine\b/i, name: 'Betadine Gargle', defaultDosage: '' },
  { regex: /\bclindamycin(?:\s*\d+)?\b/i, name: 'Clindamycin', defaultDosage: '300mg' },
  { regex: /\bazithromycin(?:\s*\d+)?\b/i, name: 'Azithromycin', defaultDosage: '500mg' },
];

function extractSeverity(text) {
  if (/\bsevere\b|\bdeep\b|\bacute\b/i.test(text)) return 'severe';
  if (/\bmoderate\b/i.test(text)) return 'moderate';
  if (/\bmild\b|\bincipient\b|\bslight\b/i.test(text)) return 'mild';
  return '';
}

function extractSurfaces(text) {
  const found = new Set();
  for (const s of SURFACE_MAP) {
    if (s.regex.test(text)) {
      s.codes.forEach(c => found.add(c));
    }
  }
  return Array.from(found).join('');
}

function extractFrequency(text) {
  if (/\b(?:bd|twice\s*(?:a\s*)?day|twice\s*daily|2\s*times)\b/i.test(text)) return '1-0-1';
  if (/\b(?:tds|thrice\s*(?:a\s*)?day|thrice\s*daily|three\s*times|3\s*times)\b/i.test(text)) return '1-1-1';
  if (/\b(?:od|once\s*(?:a\s*)?day|once\s*daily|1\s*time)\b/i.test(text)) return '1-0-0';
  if (/\b(?:hs|bedtime|night\s*only)\b/i.test(text)) return '0-0-1';
  if (/\b(?:sos|when\s*needed|as\s*needed|for\s*pain)\b/i.test(text)) return 'SOS';
  return '1-0-1';
}

function extractDuration(text) {
  const m = text.match(/\b(\d+)\s*(days?|weeks?)\b/i);
  if (!m) return '5 days';
  return `${m[1]} ${m[2].toLowerCase()}`;
}

export function parseDentalDictation(rawText) {
  const text = (rawText || '').trim();
  if (!text) return { teeth: [], medicines: [], notes: '' };

  const teeth = [];
  const toothMatches = [...text.matchAll(/\b(?:tooth(?:\s*(?:number|no\.?|#))?\s*)([1-4][1-8])\b/gi)];

  if (toothMatches.length > 0) {
    for (let i = 0; i < toothMatches.length; i++) {
      const match = toothMatches[i];
      const num = parseInt(match[1], 10);
      if (!VALID_FDI_TEETH.has(num)) continue;

      const start = match.index;
      const nextToothStart = i + 1 < toothMatches.length ? toothMatches[i + 1].index : text.length;
      const rxStartMatch = text.slice(start, nextToothStart).search(/\b(?:prescribe|rx|tablet|tab|cap|syrup|mouthwash)\b/i);
      const end = rxStartMatch >= 0 ? start + rxStartMatch : nextToothStart;
      const chunk = text.slice(start, end);

      const diagnoses = DIAGNOSIS_KEYWORDS.filter(d => d.regex.test(chunk)).map(d => d.label);
      const treatmentMatch = TREATMENT_KEYWORDS.find(t => t.regex.test(chunk));
      const severity = extractSeverity(chunk);
      const surface = extractSurfaces(chunk);

      teeth.push({
        tooth: num,
        diagnoses,
        surface,
        treatment: treatmentMatch ? treatmentMatch.label : '',
        severity,
        status: 'active',
        outcome: '',
        notes: '',
      });
    }
  }

  // Extract medicines
  const medicines = [];
  const seenDrugs = new Set();
  for (const drug of DRUG_PATTERNS) {
    const m = text.match(drug.regex);
    if (!m || seenDrugs.has(drug.name)) continue;
    seenDrugs.add(drug.name);

    const idx = m.index || 0;
    const windowText = text.slice(idx, Math.min(text.length, idx + 80));
    const dosageMatch = m[0].match(/\b(\d{2,4})\b/);
    const dosage = dosageMatch ? `${dosageMatch[1]}mg` : drug.defaultDosage;

    medicines.push({
      name: drug.name,
      dosage,
      frequency: extractFrequency(windowText),
      duration: extractDuration(windowText),
      timing: /\bbefore\s*(?:food|meal)\b/i.test(windowText) ? 'before' : 'after',
      rate: 0,
    });
  }

  // Extract clinical notes if explicitly dictated
  let notes = '';
  const noteMatch = text.match(/\bnotes?\s*[:\-]?\s*(.+)$/i);
  if (noteMatch && noteMatch[1]) {
    notes = noteMatch[1].trim();
  }

  return { teeth, medicines, notes };
}
