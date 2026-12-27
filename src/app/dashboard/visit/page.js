'use client';

import { useState, useEffect, Suspense, useRef, useContext, useCallback, Fragment } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { ToastContext, SidebarContext } from '../layout';
import { Stethoscope, ClipboardCheck, ArrowLeft, Search, X, CheckCircle2, Clock, ChevronDown, ChevronRight, Pencil, Plus, Printer, Send, Save } from 'lucide-react';
import { CLINIC } from '@/config/clinic';
import { TREATMENTS, TREATMENT_NAMES, getTreatmentName, getDefaultFee, normalizeTreatmentFee, suggestTreatment } from '@/lib/treatments';
import { COMMON_MEDICINES } from '@/lib/medicines';

import { apiFetch } from '@/lib/clientApi';
import { fetchCached, invalidateFetchCache } from '@/lib/clientFetchCache';
import { RATING_CATEGORIES } from '@/lib/constants';
import { VISIT_MODES, deriveVisitMode, getVisitModeLabel } from '@/lib/visitModes';
import { normalizeVisitLayout } from '@/lib/visitLayout';
import PrescriptionPreview from '@/components/PrescriptionPreview';
import CameraViewfinder from '@/components/CameraViewfinder';

import PerToothDiagnosisPanel from '@/components/PerToothDiagnosisPanel';
import ToothGridLegend from '@/components/ToothGridLegend';
import ToothChartCard from '@/components/visit/ToothChartCard';
import VisitNotesCard from '@/components/visit/VisitNotesCard';
import ProvisionalDiagnosisCard from '@/components/visit/ProvisionalDiagnosisCard';
import AttachmentsPanel from '@/components/visit/AttachmentsPanel';
import PrescriptionCard from '@/components/visit/PrescriptionCard';
import AdviceCard from '@/components/visit/AdviceCard';
import Findings from '@/components/visit/IntraOralFindings';
import VisitSummary from '@/components/visit/VisitSummary';
import ContextSidebar from '@/components/visit/ContextSidebar';
import VoiceDictationBar from '@/components/visit/VoiceDictationBar';
import WalkInDrawer from '@/components/visit/WalkInDrawer';
import EditPatientDrawer from '@/components/visit/EditPatientDrawer';

const DRAFT_KEY_PREFIX = 'visit_draft';

function getDraftSessionId() {
  try {
    let id = sessionStorage.getItem('visit_draft_session');
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      sessionStorage.setItem('visit_draft_session', id);
    }
    return id;
  } catch {
    return 'fallback';
  }
}

function draftKeyFor(appointmentId, sessionId) {
  // Walk-ins always stay session-scoped — using patientProfile.id here would flip
  // the key mid-edit once the profile loads, orphaning the in-progress draft.
  if (appointmentId) return `${DRAFT_KEY_PREFIX}:appt:${appointmentId}`;
  return `${DRAFT_KEY_PREFIX}:new:${sessionId}`;
}

const TEMPLATES_KEY = 'visit_templates';
const RX_TEMPLATES_KEY = 'rx_templates';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', icon: '\u{1F4B5}' },
  { value: 'upi', label: 'UPI', icon: '\u{1F4F1}' },
  { value: 'card', label: 'Card', icon: '\u{1F4B3}' },
  { value: 'other', label: 'Other', icon: '\u{1FA99}' },
];

function upiDeepLink(amount, txnRef, note) {
  const pa = encodeURIComponent(process.env.NEXT_PUBLIC_UPI_ID || 'clinic@upi');
  const am = encodeURIComponent(amount.toString());
  const tr = encodeURIComponent(txnRef || '');
  const tn = encodeURIComponent(note || '');
  return `upi://pay?pa=${pa}&am=${am}&tn=${tn}${tr ? `&tr=${tr}` : ''}`;
}

const CONSULTATION_DEFAULT = 200;
const LOCATIONS = ['Hudco', 'Bhilai', 'Durg', 'Nehru Nagar', 'Borsi'];
const PHONE_PREFIX = '+91';
function stripPhonePrefix(v) { return v?.replace(/^(\+91|91)/, '') || v || ''; }
function withPhonePrefix(v) { const s = stripPhonePrefix(v); return s ? `${PHONE_PREFIX}${s}` : ''; }
const CONSULTATION_STEP = 100;
const TREATMENT_STEP = 50;

const DEFAULT_VISIT_LAYOUT = {
  leftColumn: [
    { id: 'chiefComplaint', label: 'Chief Complaint', enabled: true },
    { id: 'medicalHistory', label: 'Medical / Dental History', enabled: false },
    { id: 'toothChart', label: 'Tooth Chart', enabled: true },
    { id: 'findings', label: 'Findings', enabled: true },
    { id: 'overallDiagnosis', label: 'Overall Diagnosis', enabled: true },
    { id: 'treatmentPlan', label: 'Treatment Plan', enabled: true },
    { id: 'examination', label: 'Examination', enabled: true },
    { id: 'prescription', label: 'Prescription', enabled: true },
    { id: 'advice', label: 'Advice', enabled: true },
    { id: 'visitSummary', label: 'Visit Summary', enabled: true },
  ],
  rightColumn: [
    { id: 'patientSummary', label: 'Patient Summary', enabled: true },
    { id: 'toothGridLegend', label: 'Dental Legend', enabled: true },
    { id: 'attachments', label: 'Attachments', enabled: true },
    { id: 'contextSidebar', label: 'Context Sidebar', enabled: true },
  ],
};

const EMPTY_VISIT_FORM = {
  patientName: '',
  patientPhone: '',
  patientAge: '',
  patientSex: '',
  patientLocation: '',
  treatment: '',
  consultationFee: '',
  treatmentCharges: '',
  medicineCharges: 0,
  diagnosis: '',
  medicines: [],
  followUpDate: '',
  followUpInstructions: '',
  notes: '',
  adviceSelected: [],
  diagnosisSelected: [],
  toothDiagnoses: [],
  chiefComplaint: '',
  generalExamination: '',
  extraOralExamination: '',
};

function cleanOptionalText(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || undefined;
}

function normalizeVisitForm(value = {}) {
  const next = { ...EMPTY_VISIT_FORM, ...value };
  for (const key of [
    'patientName', 'patientPhone', 'patientAge', 'patientSex', 'patientLocation',
    'treatment', 'consultationFee', 'treatmentCharges', 'diagnosis',
    'followUpDate', 'followUpInstructions', 'notes',
    'chiefComplaint', 'generalExamination', 'extraOralExamination',
  ]) {
    next[key] = typeof next[key] === 'string' ? next[key] : '';
  }
  next.medicineCharges = next.medicineCharges ?? 0;
  next.medicines = Array.isArray(next.medicines) ? next.medicines : [];
  next.adviceSelected = Array.isArray(next.adviceSelected) ? next.adviceSelected : [];
  next.diagnosisSelected = Array.isArray(next.diagnosisSelected) ? next.diagnosisSelected : [];
  next.toothDiagnoses = Array.isArray(next.toothDiagnoses) ? next.toothDiagnoses : [];
  return next;
}

const FREQUENCY_OPTIONS = ['Daily one time', 'Twice a day', 'Thrice a day'];
const DURATION_OPTIONS = [3, 5, 7, 10, 14, 21, 30];
const TIMING_OPTIONS = [
  { value: 'after', label: 'After meal' },
  { value: 'before', label: 'Before meal' },
];

function resolveTreatmentId(value) {
  if (!value) return null;
  if (typeof value === 'object') return value.treatmentId || value.id || null;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  const treatment = TREATMENTS.find(t =>
    t.id === value ||
    t.name.toLowerCase() === normalized ||
    t.aliases?.some(alias => alias.toLowerCase() === normalized)
  );
  return treatment?.id || value;
}

function normalizeSex(sex) {
  if (!sex) return '';
  const lower = sex.toLowerCase();
  if (lower === 'm' || lower === 'male') return 'Male';
  if (lower === 'f' || lower === 'female') return 'Female';
  if (lower === 'o' || lower === 'other') return 'Other';
  return sex.charAt(0).toUpperCase() + sex.slice(1);
}

export default function VisitPage() {
  return (
    <Suspense fallback={
      <div className="bg-gray-50 dark:bg-gray-950 flex items-center justify-center p-4">
        <div className="animate-pulse text-gray-400 dark:text-gray-500 text-sm">Loading...</div>
      </div>
    }>
      <VisitPageInner />
    </Suspense>
  );
}

function VisitPageInner() {
  const { showToast, activeClinic } = useContext(ToastContext);
  const { setSidebarCollapsed } = useContext(SidebarContext);
  const searchParams = useSearchParams();
  const router = useRouter();

  const [appointmentId, setAppointmentId] = useState(searchParams.get('appointmentId'));
  const prefillName = searchParams.get('name') || '';
  const prefillTreatment = searchParams.get('treatment') || '';
  const prefillCc = searchParams.get('cc') || '';
  const returnTo = searchParams.get('returnTo') || 'appointments';

  const [visitMode, setVisitMode] = useState(() => deriveVisitMode(searchParams, null));

  const isEdit = visitMode === VISIT_MODES.EDIT_COMPLETED_VISIT;

  const [form, setForm] = useState(() => normalizeVisitForm({
    ...EMPTY_VISIT_FORM,
    patientName: prefillName,
    treatment: prefillTreatment,
    chiefComplaint: prefillCc,
  }));
  const [adviceOptions, setAdviceOptions] = useState([]);
  const [diagnosisOptions, setDiagnosisOptions] = useState([]);
  const [selectedTooth, setSelectedTooth] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const [searchResults, setSearchResults] = useState([]);
  const [recentPatients, setRecentPatients] = useState([]);
  const [searchState, setSearchState] = useState('idle');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaFiles, setMediaFiles] = useState([]);
  const [mediaTag, setMediaTag] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [sendingReviewLink, setSendingReviewLink] = useState(false);
  const [patientRatings, setPatientRatings] = useState({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [savingRatings, setSavingRatings] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState(null); // 'history' | 'followup' | null
  const [historyModalTab, setHistoryModalTab] = useState('history'); // 'history' | 'billing'
  const [followupModalTab, setFollowupModalTab] = useState('followup'); // 'followup' | 'files'
  const [activeStep, setActiveStep] = useState(1); // 1: Chart & Examine | 2: Diagnose & Plan | 3: Prescribe & Finish
  const [walkInPrefill, setWalkInPrefill] = useState({ name: '', phone: '' });
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [treatmentFavorites, setTreatmentFavorites] = useState([]);
  const [feeOverrides, setFeeOverrides] = useState({});
  const [customTreatments, setCustomTreatments] = useState([]);
  const [medicineList, setMedicineList] = useState([]);
  const [medicineSettings, setMedicineSettings] = useState({ salts: {}, custom: [], usage: {}, templates: [] });
  const [medicineTemplates, setMedicineTemplates] = useState([]);
  const [showMedicineTemplateInput, setShowMedicineTemplateInput] = useState(false);
  const [medicineTemplateName, setMedicineTemplateName] = useState('');
  const [savingMedicineTemplate, setSavingMedicineTemplate] = useState(false);
  const [medicineUsage, setMedicineUsage] = useState({});

  // Merge catalog defaults with settings overrides
  const getFee = useCallback((id) => {
    if (feeOverrides[id] !== undefined) return feeOverrides[id];
    return getDefaultFee(id);
  }, [feeOverrides]);

  // Escape closes preview and per-tooth panel
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        if (showPreview) { setShowPreview(false); }
        if (selectedTooth) { setSelectedTooth(null); }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPreview, selectedTooth, setSidebarCollapsed]);

  // Restore sidebar on unmount
  useEffect(() => () => setSidebarCollapsed(false), [setSidebarCollapsed]);

  // Load settings — google maps URL + treatment favorites
  useEffect(() => {
    fetch('/api/dashboard/settings')
      .then(r => r.json())
      .then(data => {
        if (data.settings?.google_maps?.review_url) setGoogleMapsUrl(data.settings.google_maps.review_url);
        if (data.settings?.treatments?.favorites) setTreatmentFavorites(data.settings.treatments.favorites);
        if (data.settings?.treatments?.feeOverrides) setFeeOverrides(data.settings.treatments.feeOverrides);
        if (data.settings?.treatments?.custom) setCustomTreatments(data.settings.treatments.custom);
        const ms = data.settings?.medicines;
        if (ms?.salts && Object.keys(ms.salts).length > 0) {
          const customNames = (ms.custom || []).map(s => typeof s === 'string' ? s : s.name);
          const names = Object.entries(ms.salts)
            .filter(([_, v]) => v.enabled !== false)
            .map(([k]) => k)
            .concat(customNames)
            .sort();
          setMedicineList(names);
        } else {
          setMedicineList(COMMON_MEDICINES);
        }
        if (ms) setMedicineSettings({ salts: ms.salts || {}, custom: ms.custom || [], usage: ms.usage || {}, templates: ms.templates || [] });
        if (ms?.usage) setMedicineUsage(ms.usage);
        if (ms?.templates) setMedicineTemplates(ms.templates);
        if (data.settings?.visit_layout) {
          setVisitLayout(normalizeVisitLayout(data.settings.visit_layout, DEFAULT_VISIT_LAYOUT));
        }
      })
      .catch(() => {});
  }, []);

  // Stable callbacks for ToothGrid + PerToothDiagnosisPanel
  const stableSetSelectedTooth = useCallback(setSelectedTooth, [setSelectedTooth]);
  const handleQuickDiagnosis = useCallback((tooth, diag) => {
    setForm(f => {
      const existing = f.toothDiagnoses.filter(t => t.tooth !== tooth);
      if (diag === null) return { ...f, toothDiagnoses: existing };
      const prev = f.toothDiagnoses.find(t => t.tooth === tooth);
      const diagnoses = prev?.diagnoses?.includes(diag)
        ? prev.diagnoses.filter(d => d !== diag)
        : [...(prev?.diagnoses || []), diag];
      const hasContent = diagnoses.length > 0 || prev?.severity || prev?.outcome || prev?.treatment || prev?.surface || prev?.notes;
      const next = hasContent
        ? [...existing, { tooth, diagnoses, surface: prev?.surface || '', treatment: prev?.treatment || '', severity: prev?.severity || '', status: prev?.status || 'active', outcome: prev?.outcome || '', notes: prev?.notes || '' }]
        : existing;
      return { ...f, toothDiagnoses: next };
    });
  }, []);
  const handleToothEntryUpdate = useCallback((tooth, entry) => {
    setForm(f => {
      const existing = f.toothDiagnoses.filter(t => t.tooth !== tooth);
      const next = [...existing, entry];
      return { ...f, toothDiagnoses: next };
    });
  }, []);
  const handleToothSave = useCallback((entry) => {
    setForm(f => {
      const existing = f.toothDiagnoses.filter(t => t.tooth !== entry.tooth);
      const hasContent = entry.diagnoses?.length > 0 || entry.severity || entry.outcome || entry.treatment || entry.surface || entry.notes;
      const next = hasContent ? [...existing, entry] : existing;
      return { ...f, toothDiagnoses: next };
    });
  }, []);
  const handleToothClose = useCallback(() => setSelectedTooth(null), []);

  const toggleDiagnosisOption = useCallback((item) => {
    setForm(f => ({
      ...f,
      diagnosisSelected: f.diagnosisSelected.includes(item)
        ? f.diagnosisSelected.filter(d => d !== item)
        : [...f.diagnosisSelected, item],
    }));
  }, []);

  // Full context data
  const [appointmentMeta, setAppointmentMeta] = useState(null);
  const [patientProfile, setPatientProfile] = useState(null);

  // Drafts are scoped per appointment/patient so walk-ins cannot overwrite each other.
  const draftSessionId = useRef(getDraftSessionId()).current;
  const draftKey = draftKeyFor(appointmentId, draftSessionId);

  const [patientVisits, setPatientVisits] = useState([]);
  const [patientMessages, setPatientMessages] = useState([]);
  const [patientFamily, setPatientFamily] = useState([]);
  const [medicalHistory, setMedicalHistory] = useState({ allergies: '', chronicConditions: '', bloodGroup: '', bp: '', weight: '', medications: '', habits: {}, address: '', occupation: '', dentalHistory: '', familyHistory: '' });
  const habits = medicalHistory.habits || {};
  const [loadingExtra, setLoadingExtra] = useState(false);

  // Multi-treatment state (book-style)
  const [treatmentFees, setTreatmentFees] = useState(() => {
    const initial = {};
    if (prefillTreatment) {
      const key = TREATMENTS.find(t => t.id === prefillTreatment || t.name === prefillTreatment)?.id || prefillTreatment;
      initial[key] = { amount: getDefaultFee(key), quantity: 1, source: 'manual', label: getTreatmentName(key) };
    }
    return initial;
  });

  // Declared after form + treatmentFees — both are read by the callback body.
  const hasDraftContent = useCallback(() => Boolean(
    form.patientName || form.diagnosis || form.medicines.length > 0 || form.notes ||
    Object.keys(treatmentFees).length > 0 || form.followUpDate || form.adviceSelected.length > 0 ||
    form.diagnosisSelected.length > 0 || form.toothDiagnoses.length > 0 || form.chiefComplaint ||
    form.generalExamination || form.extraOralExamination
  ), [form, treatmentFees]);

  const [consultationFee, setConsultationFee] = useState(CONSULTATION_DEFAULT);

  const selectedTreatments = Object.keys(treatmentFees);
  const computedTreatmentCharges = Object.values(treatmentFees).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const totalFees = consultationFee + computedTreatmentCharges + (Number(form.medicineCharges) || 0);

  // --- NEW Chart -> Billing Sync Effect ---
  useEffect(() => {
    if (!form.toothDiagnoses) return;
    
    // Aggregate treatments from chart
    const chartTreatments = {};
    for (const td of form.toothDiagnoses) {
      if (!td.treatment) continue;
      const t = TREATMENTS.find(tr => tr.id === td.treatment || tr.name === td.treatment);
      const key = t ? t.id : td.treatment;
      
      if (!chartTreatments[key]) {
        chartTreatments[key] = { count: 0, label: t ? t.name : td.treatment };
      }
      chartTreatments[key].count += 1;
    }

    setTreatmentFees(prev => {
      let changed = false;
      const next = { ...prev };

      // 1. Add or update auto items
      for (const [key, { count, label }] of Object.entries(chartTreatments)) {
        if (!next[key]) {
          next[key] = { amount: getFee(key) * count, quantity: count, source: 'auto', label };
          changed = true;
        } else if (next[key].source === 'auto' && next[key].quantity !== count) {
          next[key] = { ...next[key], quantity: count, amount: getFee(key) * count };
          changed = true;
        }
      }

      // 2. Remove auto items that are no longer in chart
      for (const key of Object.keys(next)) {
        if (next[key].source === 'auto' && !chartTreatments[key]) {
          delete next[key];
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [form.toothDiagnoses, feeOverrides, getFee]);

  // Auto-calculate medicine charges from individual rates
  useEffect(() => {
    const total = form.medicines.reduce((sum, m) => sum + (Number(m.rate) || 0), 0);
    if (Number(form.medicineCharges) !== total) {
      setForm(f => ({ ...f, medicineCharges: total }));
    }
  }, [form.medicines, form.medicineCharges]);

  function toggleTreatment(name) {
    setTreatmentFees(prev => {
      const key = TREATMENTS.find(t => t.id === name || t.name === name)?.id || name;
      if (prev[key] !== undefined) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: { amount: getFee(key), quantity: 1, source: 'manual', label: getTreatmentName(key) } };
    });
  }

  function addCustomTreatment() {
    const name = prompt('Enter treatment name:');
    if (name && name.trim()) {
      const trimmed = name.trim();
      setTreatmentFees(prev => {
        if (prev[trimmed] !== undefined) return prev;
        return { ...prev, [trimmed]: { amount: 0, quantity: 1, source: 'manual', label: trimmed } };
      });
    }
  }

  function adjustConsultation(delta) {
    setConsultationFee(prev => Math.max(0, prev + delta));
  }

  function adjustTreatmentFee(key, delta) {
    setTreatmentFees(prev => {
      if (!prev[key]) return prev;
      return {
        ...prev,
        [key]: {
          ...prev[key],
          amount: Math.max(0, (prev[key].amount || 0) + delta),
          source: 'manual'
        }
      };
    });
  }

  function handleUpdateTreatmentFee(key, value) {
    setTreatmentFees(prev => ({
      ...prev,
      [key]: { ...prev[key], amount: Number(value) || 0, source: 'manual' }
    }));
  }

  function handleUpdateConsultationFee(value) {
    setConsultationFee(Number(value) || 0);
  }

  function handleAdjustQuantity(key, delta) {
    setTreatmentFees(prev => {
      const item = prev[key];
      if (!item) return prev;
      const newQty = Math.max(1, (item.quantity || 1) + delta);
      const unitFee = item.source === 'auto' && item.quantity > 0
        ? Math.round(item.amount / item.quantity)
        : getFee(key);
      return {
        ...prev,
        [key]: { ...item, quantity: newQty, amount: unitFee * newQty, source: 'manual' }
      };
    });
  }
  
  const [symptomInput, setSymptomInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef(null);
  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const formReadyRef = useRef(false);
  const queryRef = useRef('');
  const searchCacheRef = useRef(new Map());
  const explicitMode = useRef(!!searchParams.get('mode'));
  const modeCorrected = useRef(false);

  // Auto-save draft
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftAvailable, setDraftAvailable] = useState(false);

  // Templates
  const [templates, setTemplates] = useState([]);
  const [templateName, setTemplateName] = useState('');
  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [showTemplateLoad, setShowTemplateLoad] = useState(false);

  // Rx Templates
  const [rxTemplates, setRxTemplates] = useState([]);
  const [rxTemplateName, setRxTemplateName] = useState('');
  const [showRxTemplateInput, setShowRxTemplateInput] = useState(false);
  const [showRxTemplateLoad, setShowRxTemplateLoad] = useState(false);

  // Salt search
  const [saltSearch, setSaltSearch] = useState('');
  const [showCustomLocation, setShowCustomLocation] = useState(false);

  // Payment
  const [paymentStatus, setPaymentStatus] = useState('pending');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [paidAmount, setPaidAmount] = useState(0);
  const [sendingPaymentLink, setSendingPaymentLink] = useState(false);

  // Cockpit state
  const [showWalkInDrawer, setShowWalkInDrawer] = useState(false);
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [formDirty, setFormDirty] = useState(false);
  const formDirtyTimerRef = useRef(null);
  const [examinationOpen, setExaminationOpen] = useState(null); // null=auto, true=open, false=collapsed
  const [showMedicalSummary, setShowMedicalSummary] = useState(false);
  const [showDentalSummary, setShowDentalSummary] = useState(false);
  const [visitLayout, setVisitLayout] = useState(null);
  const [showPatientSearch, setShowPatientSearch] = useState(false);

  // Derived per-tooth state for the editor
  const selectedToothEntry = selectedTooth
    ? form.toothDiagnoses.find(t => t.tooth === selectedTooth)
    : null;
  const selectedToothHistory = selectedTooth
    ? (patientVisits || []).filter(v => {
        const td = v.tooth_diagnoses;
        return td && Array.isArray(td) && td.some(e => e.tooth === selectedTooth);
      }).flatMap(v => {
        const entries = (v.tooth_diagnoses || []).filter(e => e.tooth === selectedTooth);
        return entries.map(e => ({
          year: v.date?.slice(0, 4),
          date: v.date,
          text: `${e.diagnoses?.join(', ') || v.diagnosis || ''}${e.treatment ? ' — ' + getTreatmentName(e.treatment) : ''}`,
        }));
      })
    : [];

  useEffect(() => {
    setForm(f => ({
      ...f,
      patientName: prefillName || f.patientName,
      treatment: prefillTreatment || f.treatment,
    }));
  }, [prefillName, prefillTreatment]);

  // Fetch diagnosis & advice options from settings
  useEffect(() => {
    fetch('/api/dashboard/settings')
      .then(r => r.json())
      .then(data => {
        if (data.settings?.checklists?.advice) {
          setAdviceOptions(data.settings.checklists.advice);
        }
        if (data.settings?.checklists?.diagnosis) {
          setDiagnosisOptions(data.settings.checklists.diagnosis);
        }
      })
      .catch(() => {});
  }, []);

  // ── Patient profile helpers (extracted for reuse) ──
  function loadPatientSideData(patientId) {
    if (!patientId) return;
    setLoadingExtra(true);
    Promise.all([
      fetchCached(`/api/dashboard/patients/${patientId}/messages?limit=10`)
        .then(mData => { if (mData.messages) setPatientMessages(mData.messages); })
        .catch(() => {}),
      fetchCached(`/api/dashboard/patients/${patientId}/family`)
        .then(fData => { if (fData.family) setPatientFamily(fData.family); })
        .catch(() => {}),
    ]).finally(() => setLoadingExtra(false));
  }

  function applyPatientProfile(p) {
    setPatientProfile(p);
    setForm(f => ({ ...f, patientAge: p.age?.toString() || '', patientSex: normalizeSex(p.sex), patientLocation: p.location || '' }));
    if (p.location && !LOCATIONS.includes(p.location)) setShowCustomLocation(true);
    if (p.allergies !== undefined || p.chronicConditions !== undefined || p.bloodGroup !== undefined || p.bp !== undefined || p.weight !== undefined || p.medications !== undefined) {
      setMedicalHistory({
        allergies: p.allergies || '',
        chronicConditions: p.chronicConditions || '',
        bloodGroup: p.bloodGroup || '',
        bp: p.bp || '',
        weight: p.weight || '',
        medications: p.medications || '',
      });
    }
    if (p.visits) setPatientVisits(p.visits);
  }

  async function loadPatientProfile(id) {
    const pData = await fetchCached(`/api/dashboard/patients/${id}`);
    if (pData.patient) {
      applyPatientProfile({ ...pData.patient, visits: pData.visits });
      if (pData.review_url) setGoogleMapsUrl(pData.review_url);
      loadPatientSideData(pData.patient.id);
    }
  }

  // Load patient profile when entering via patientId (e.g. New Visit from patient profile)
  useEffect(() => {
    const pid = searchParams.get('patientId');
    if (!pid || appointmentId) return;
    setLoadingExtra(true);
    fetchCached(`/api/dashboard/patients/${pid}`)
      .then(pData => {
        if (pData.patient) {
          applyPatientProfile({ ...pData.patient, visits: pData.visits });
          if (pData.review_url) setGoogleMapsUrl(pData.review_url);
          const mergedTooth = mergeToothDiagnoses(pData.visits);
          setForm(f => ({
            ...f,
            patientName: pData.patient.name || '',
            patientPhone: (pData.patient.phone || '').replace(/\D/g, ''),
            patientAge: pData.patient.age?.toString() || '',
            patientSex: normalizeSex(pData.patient.sex),
            patientLocation: pData.patient.location || '',
            toothDiagnoses: mergedTooth.length > 0 ? mergedTooth : f.toothDiagnoses,
          }));
          loadPatientSideData(pData.patient.id);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingExtra(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId]);

  // Load existing visit data (auto-fill all fields)
  useEffect(() => {
    if (!appointmentId) return;
    fetchCached(`/api/dashboard/appointments?id=${appointmentId}`)
      .then(data => {
        const a = data.appointment || data;
        if (a) {
          setAppointmentMeta(a);
          setForm(normalizeVisitForm({
            ...EMPTY_VISIT_FORM,
            patientName: a.patient_name || '',
            patientPhone: (a.patient_phone || '').replace(/\D/g, ''),
            patientAge: '',
            patientSex: '',
            patientLocation: a.location || '',
            treatment: a.treatment || '',
            consultationFee: '',
            treatmentCharges: '',
            medicineCharges: a.medicine_charges?.toString() || 0,
            diagnosis: a.diagnosis || '',
            medicines: Array.isArray(a.medicines) ? a.medicines : [],
            followUpDate: a.follow_up_date?.slice(0, 10) || '',
            followUpInstructions: a.follow_up_instructions || '',
            notes: a.notes || '',
            adviceSelected: Array.isArray(a.advice_selected) ? a.advice_selected : [],
            diagnosisSelected: Array.isArray(a.diagnosis_selected) ? a.diagnosis_selected : [],
            toothDiagnoses: Array.isArray(a.tooth_diagnoses) ? a.tooth_diagnoses.map(td => ({
              ...td,
              treatment: resolveTreatmentId(td.treatment) || td.treatment,
            })) : [],
            chiefComplaint: a.chief_complaint || '',
            generalExamination: a.general_examination || '',
            extraOralExamination: a.extra_oral_examination || '',
          }));
          const savedTreatments = Array.isArray(a.treatments) && a.treatments.length > 0
            ? a.treatments
            : a.treatment ? [a.treatment] : [];
          const fees = {};
          const savedTotal = Number(a.treatment_charges) || 0;
          const defaultTotal = savedTreatments.reduce((sum, n) => sum + getFee(n), 0);
          savedTreatments.forEach(name => {
            const id = resolveTreatmentId(name) || name;
            const defaultFee = getFee(id);
            const raw = savedTotal > 0 && defaultTotal > 0
              ? Math.round(defaultFee * savedTotal / defaultTotal)
              : defaultFee;
            fees[id] = normalizeTreatmentFee(raw, id);
          });
          setTreatmentFees(fees);
          if (a.consultation_fee) {
            setConsultationFee(a.consultation_fee);
          }
          if (a.payment_status) setPaymentStatus(a.payment_status);
          if (a.payment_method) setPaymentMethod(a.payment_method);
          if (a.transaction_id) setTransactionId(a.transaction_id);
          if (a.paid_amount) setPaidAmount(a.paid_amount);
          // Correct mode when appointment status disagrees with URL-derived mode
          if (!explicitMode.current && a.status === 'completed' && !modeCorrected.current) {
            modeCorrected.current = true;
            setVisitMode(VISIT_MODES.EDIT_COMPLETED_VISIT);
          }
          if (a.patient_id) {
            loadPatientProfile(a.patient_id);
          } else if (a.patient_phone) {
            (async () => {
              try {
                const pData = await fetchCached(`/api/dashboard/patients/search?q=${encodeURIComponent(a.patient_phone)}`);
                const match = (pData.patients || []).find(p => p.phone === a.patient_phone);
                if (match) {
                  applyPatientProfile(match);
                  loadPatientSideData(match.id);
                }
              } catch {}
            })();
          }
        }
      })
      .catch(e => console.error('Failed to load appointment for edit:', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId, isEdit, getFee, visitMode]);

  // Symptom auto-suggest
  useEffect(() => {
    if (symptomInput.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    const timer = setTimeout(() => {
      const results = suggestTreatment(symptomInput);
      setSuggestions(results);
      setShowSuggestions(results.length > 0);
    }, 200);
    return () => clearTimeout(timer);
  }, [symptomInput]);

  // Patient search for walk-in
  useEffect(() => {
    const abort = new AbortController();
    const query = (form.patientName || '').trim();
    queryRef.current = query;
    if (appointmentId || query.length < 2) {
      setSearchResults([]);
      setSearchState('idle');
      return;
    }
    setSearchState('searching');
    const cacheKey = query.toLowerCase();
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      setSearchResults(cached);
      setSearchState(cached.length > 0 ? 'success' : 'empty');
      return;
    }
    // Instant local match from preloaded recentPatients while server responds
    const localMatches = (recentPatients || []).filter(p =>
      (p.name || '').toLowerCase().includes(cacheKey) ||
      (p.phone || '').includes(query)
    );
    if (localMatches.length > 0) {
      setSearchResults(localMatches.slice(0, 10));
    } else {
      setSearchResults([]);
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/dashboard/patients/search?q=${encodeURIComponent(query)}`, { signal: abort.signal });
        const data = await res.json();
        const results = data.patients || [];
        searchCacheRef.current.set(cacheKey, results);
        if (queryRef.current !== query) return; // stale
        setSearchResults(results);
        setSearchState(results.length > 0 ? 'success' : 'empty');
      } catch (e) { if (e.name !== 'AbortError') setSearchState('idle'); }
    }, 150);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [form.patientName, appointmentId, recentPatients]);

  // Auto-highlight first result
  useEffect(() => {
    setHighlightedIndex(searchState === 'success' && searchResults.length > 0 ? 0 : -1);
  }, [searchResults, searchState]);

  // Preload recent patients when opening /dashboard/visit directly
  useEffect(() => {
    if (appointmentId || patientProfile) return;
    let cancelled = false;
    fetchCached('/api/dashboard/patients')
      .then(data => {
        if (cancelled) return;
        const list = data?.patients ?? data;
        if (Array.isArray(list)) setRecentPatients(list.slice(0, 10));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [appointmentId, patientProfile]);

  // ── Auto-save draft to localStorage ──
  useEffect(() => {
    if (!formReadyRef.current) return;
    if (submitting) return;
    // Don't save drafts while the success screen is showing (post-submit)
    if (result) return;
    // Don't save if form is empty — nothing to restore
    if (!hasDraftContent()) return;
    const timer = setTimeout(() => {
      const draft = {
        form: { ...form },
        treatmentFees: { ...treatmentFees },
        consultationFee,
        medicalHistory: { ...medicalHistory },
        mediaFiles: mediaFiles.map(f => ({ name: f.name, size: f.size, type: f.type })),
        paymentStatus,
        paymentMethod,
        transactionId,
        paidAmount,
        savedAt: Date.now(),
        appointmentId,
      };
      try {
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {}
    }, 1000);
    return () => {
      clearTimeout(timer);
      // Flush the draft immediately on unmount (e.g. navigation away)
      if (!formReadyRef.current || submitting || result) return;
      if (!hasDraftContent()) return;
      try {
        const draft = {
          form: { ...form },
          treatmentFees: { ...treatmentFees },
          consultationFee,
          medicalHistory: { ...medicalHistory },
          mediaFiles: mediaFiles.map(f => ({ name: f.name, size: f.size, type: f.type })),
          paymentStatus,
          paymentMethod,
          transactionId,
          paidAmount,
          savedAt: Date.now(),
          appointmentId,
        };
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {}
    };
  }, [form, treatmentFees, consultationFee, medicalHistory, mediaFiles, submitting, result, appointmentId, draftKey, hasDraftContent, paymentStatus, paymentMethod, transactionId, paidAmount]);

  // ── Save draft on tab close / refresh ──
  useEffect(() => {
    function handleBeforeUnload(e) {
      if (!formReadyRef.current || submitting || result) return;
      if (!hasDraftContent()) return;
      // Ask the browser to confirm before losing in-progress clinical work.
      e.preventDefault();
      e.returnValue = '';
      try {
        const draft = {
          form: { ...form },
          treatmentFees: { ...treatmentFees },
          consultationFee,
          medicalHistory: { ...medicalHistory },
          mediaFiles: mediaFiles.map(f => ({ name: f.name, size: f.size, type: f.type })),
          paymentStatus,
          paymentMethod,
          transactionId,
          paidAmount,
          savedAt: Date.now(),
          appointmentId,
        };
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {}
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form, treatmentFees, consultationFee, medicalHistory, mediaFiles, appointmentId, draftKey, hasDraftContent, submitting, result, paymentStatus, paymentMethod, transactionId, paidAmount]);

  // Restore draft on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.appointmentId === appointmentId) {
          setDraftAvailable(true);
        }
      }
    } catch {}
    formReadyRef.current = true;
  }, [appointmentId, draftKey]);

  async function restoreDraft() {
    try {
      const saved = localStorage.getItem(draftKey);
      if (!saved) return;
      const draft = JSON.parse(saved);
      if (draft.appointmentId !== appointmentId) return;
      setForm(normalizeVisitForm(draft.form));
      const restoredFees = {};
      Object.entries(draft.treatmentFees || {}).forEach(([k, v]) => { restoredFees[k] = normalizeTreatmentFee(v, k); });
      setTreatmentFees(restoredFees);
      if (draft.consultationFee) setConsultationFee(draft.consultationFee);
      if (draft.medicalHistory) setMedicalHistory(draft.medicalHistory);
      if (draft.paymentStatus) setPaymentStatus(draft.paymentStatus);
      if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
      if (draft.transactionId) setTransactionId(draft.transactionId);
      if (draft.paidAmount !== undefined) setPaidAmount(draft.paidAmount);
      setDraftRestored(true);
      setDraftAvailable(false);
      // Reload patient profile if restoring a walk-in draft
      if (!draft.appointmentId && (draft.form?.patientPhone || draft.form?.patientName)) {
        setLoadingExtra(true);
        try {
          const query = withPhonePrefix(draft.form.patientPhone) || draft.form.patientName;
          const searchRes = await fetch(`/api/dashboard/patients/search?q=${encodeURIComponent(query)}`);
          const searchData = await searchRes.json();
          const match = draft.form.patientPhone
            ? (searchData.patients || []).find(p => stripPhonePrefix(p.phone) === draft.form.patientPhone)
            : (searchData.patients || [])[0];
          if (match && match.id) {
            const data = await fetchCached(`/api/dashboard/patients/${match.id}`);
            if (data.patient) {
              setPatientProfile(data.patient);
              setForm(f => ({ ...f, patientSex: normalizeSex(data.patient.sex) }));
          if (data.visits) {
            setPatientVisits(data.visits);
            const lastVisit = data.visits.sort((a, b) => new Date(b.date || b.created_at) - new Date(a.date || a.created_at))[0];
            if (lastVisit) {
              setForm(f => ({
                ...f,
                treatment: lastVisit.treatment || '',
                diagnosis: lastVisit.diagnosis || '',
                chiefComplaint: lastVisit.chief_complaint || '',
                generalExamination: lastVisit.general_examination || '',
                extraOralExamination: lastVisit.extra_oral_examination || '',
                medicines: Array.isArray(lastVisit.medicines) ? lastVisit.medicines : [],
                adviceSelected: Array.isArray(lastVisit.advice_selected) ? lastVisit.advice_selected : [],
                diagnosisSelected: Array.isArray(lastVisit.diagnosis_selected) ? lastVisit.diagnosis_selected : [],
                toothDiagnoses: mergeToothDiagnoses(data.visits),
              }));
              const savedTreatments = Array.isArray(lastVisit.treatments) && lastVisit.treatments.length > 0
                ? lastVisit.treatments
                : lastVisit.treatment ? [lastVisit.treatment] : [];
              if (lastVisit.consultation_fee) setConsultationFee(Number(lastVisit.consultation_fee));
              if (savedTreatments.length > 0) {
                const fees = {};
                savedTreatments.forEach(name => {
                  const id = resolveTreatmentId(name) || name;
                  fees[id] = normalizeTreatmentFee(getFee(id), id);
                });
                setTreatmentFees(fees);
              }
            }
          }
            }
          }
        } catch (e) { console.error('restoreDraft error:', e); }
        setLoadingExtra(false);
      }
      showToast('Draft restored', 'success');
    } catch {}
  }

  function dismissDraft() {
    localStorage.removeItem(draftKey);
    setDraftAvailable(false);
  }

  // ── formDirty debounced ──
  useEffect(() => {
    if (formDirtyTimerRef.current) clearTimeout(formDirtyTimerRef.current);
    formDirtyTimerRef.current = setTimeout(() => {
      setFormDirty(true);
    }, 500);
    return () => { if (formDirtyTimerRef.current) clearTimeout(formDirtyTimerRef.current); };
  }, [form, treatmentFees, consultationFee]);

  // Load templates on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(TEMPLATES_KEY);
      if (saved) setTemplates(JSON.parse(saved));
      const savedRx = localStorage.getItem(RX_TEMPLATES_KEY);
      if (savedRx) setRxTemplates(JSON.parse(savedRx));
    } catch {}
  }, []);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    function handleKeyDown(e) {
      // Ctrl+Enter or Cmd+Enter to submit
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        const submitBtn = document.querySelector('button[type="submit"]');
        if (submitBtn && !submitBtn.disabled) submitBtn.click();
      }
      // Escape to close dropdowns
      if (e.key === 'Escape') {
        setSearchResults([]);
        setSearchState('idle');
        setShowSuggestions(false);
        setShowTemplateLoad(false);
        setShowTemplateInput(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function parseToothDiagnoses(raw) {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
      try { const p = JSON.parse(raw); return Array.isArray(p) ? p : []; }
      catch { return []; }
    }
    return [];
  }

  function mergeToothDiagnoses(visits) {
    if (!visits?.length) return [];
    const sorted = [...visits].sort((a, b) => new Date(b.date || b.created_at) - new Date(a.date || a.created_at));
    const toothMap = {};
    for (const visit of sorted) {
      const entries = parseToothDiagnoses(visit.tooth_diagnoses);
      if (entries.length === 0) continue;
      for (const entry of entries) {
        if (entry.tooth == null) continue;
        if (toothMap[entry.tooth] !== undefined) continue;
        if (!entry.diagnoses?.length && !entry.treatment && !entry.severity) continue;
        toothMap[entry.tooth] = { ...entry, treatment: resolveTreatmentId(entry.treatment) || entry.treatment };
      }
    }
    return Object.values(toothMap);
  }

  async function selectPatient(p) {
    if (!p) return;
    setForm(f => ({
      ...f,
      patientName: p.name || '',
      patientPhone: (p.phone || '').replace(/\D/g, '').slice(0, 10) || f.patientPhone,
      patientAge: p.age?.toString() || '',
      patientSex: normalizeSex(p.sex),
      patientLocation: p.location || '',
    }));
    if (p.location && !LOCATIONS.includes(p.location)) setShowCustomLocation(true);
    setSearchState('idle');
    setSearchResults([]);
    if (p.id) {
      setLoadingExtra(true);
      try {
        const data = await fetchCached(`/api/dashboard/patients/${p.id}`);
        if (data.patient) {
          const profile = data.patient;
          setPatientProfile(profile);
          if (data.review_url) setGoogleMapsUrl(data.review_url);
          if (profile.allergies !== undefined || profile.chronic_conditions !== undefined || profile.chronicConditions !== undefined || profile.blood_group !== undefined || profile.bloodGroup !== undefined || profile.bp !== undefined || profile.weight !== undefined || profile.medications !== undefined || profile.habits !== undefined || profile.address !== undefined || profile.occupation !== undefined || profile.dental_history !== undefined || profile.family_history !== undefined) {
            setMedicalHistory(mh => ({
              ...mh,
              allergies: profile.allergies || '',
              chronicConditions: profile.chronic_conditions ?? profile.chronicConditions ?? '',
              bloodGroup: profile.blood_group ?? profile.bloodGroup ?? '',
              bp: profile.bp || '',
              weight: profile.weight || '',
              medications: profile.medications || '',
              habits: profile.habits || {},
              address: profile.address || '',
              occupation: profile.occupation || '',
              dentalHistory: profile.dental_history || '',
              familyHistory: profile.family_history || '',
            }));
          }
          if (data.visits) {
            setPatientVisits(data.visits);
            const lastVisit = data.visits.sort((a, b) => new Date(b.date || b.created_at) - new Date(a.date || a.created_at))[0];
            if (lastVisit) {
              setForm(f => ({
                ...f,
                treatment: lastVisit.treatment || '',
                diagnosis: lastVisit.diagnosis || '',
                chiefComplaint: lastVisit.chief_complaint || '',
                generalExamination: lastVisit.general_examination || '',
                extraOralExamination: lastVisit.extra_oral_examination || '',
                medicines: Array.isArray(lastVisit.medicines) ? lastVisit.medicines : [],
                adviceSelected: Array.isArray(lastVisit.advice_selected) ? lastVisit.advice_selected : [],
                diagnosisSelected: Array.isArray(lastVisit.diagnosis_selected) ? lastVisit.diagnosis_selected : [],
                toothDiagnoses: mergeToothDiagnoses(data.visits),
              }));
              const savedTreatments = Array.isArray(lastVisit.treatments) && lastVisit.treatments.length > 0
                ? lastVisit.treatments
                : lastVisit.treatment ? [lastVisit.treatment] : [];
              if (lastVisit.consultation_fee) setConsultationFee(Number(lastVisit.consultation_fee));
              if (savedTreatments.length > 0) {
                const fees = {};
                savedTreatments.forEach(name => {
                  const id = resolveTreatmentId(name) || name;
                  fees[id] = normalizeTreatmentFee(getFee(id), id);
                });
                setTreatmentFees(fees);
              }
            }
          }
          Promise.all([
            fetchCached(`/api/dashboard/patients/${p.id}/messages?limit=10`)
              .then(mData => { if (mData.messages) setPatientMessages(mData.messages); })
              .catch(() => {}),
            fetchCached(`/api/dashboard/patients/${p.id}/family`)
              .then(fData => { if (fData.family) setPatientFamily(fData.family); })
              .catch(() => {}),
          ]);
        }
      } catch (e) { console.error('selectPatient error:', e); }
      setLoadingExtra(false);
    }
  }

  async function handleWalkInComplete(patientData) {
    // If patient has an id, they already exist
    if (patientData.id) {
      setAppointmentId(null);
      setAppointmentMeta(null);
      await selectPatient(patientData);
      setShowWalkInDrawer(false);
      return true;
    }

    setForm(f => ({
      ...f,
      patientName: patientData.name,
      patientPhone: stripPhonePrefix(patientData.phone || ''),
      patientAge: patientData.age?.toString() || '',
      patientSex: patientData.sex || '',
      patientLocation: patientData.location || '',
      chiefComplaint: patientData.chiefComplaint || f.chiefComplaint,
    }));
    if (patientData.location && !LOCATIONS.includes(patientData.location)) setShowCustomLocation(true);

    // No existing patient: create a real patient record before consultation starts.
    try {
      const res = await apiFetch('/api/dashboard/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: patientData.name,
          phone: patientData.phone || null,
          age: patientData.age || null,
          sex: patientData.sex || '',
          location: patientData.location || '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.patient) {
        setPatientProfile(data.patient);
        setForm(f => ({
          ...f,
          patientName: data.patient.name || patientData.name,
          patientPhone: stripPhonePrefix(data.patient.phone || patientData.phone || ''),
          patientAge: data.patient.age?.toString() || patientData.age?.toString() || '',
          patientSex: normalizeSex(data.patient.sex || patientData.sex),
          patientLocation: data.patient.location || patientData.location || '',
        }));
        setAppointmentId(null);
        setAppointmentMeta(null);
        setShowWalkInDrawer(false);
        return true;
      }

      if (res.status === 409) {
        showToast(data.error || 'Phone already belongs to another patient', 'error');
        return false;
      }

      showToast(data.error || 'Could not register patient yet', 'error');
      return false;
    } catch {
      showToast('Network error — could not register patient', 'error');
      return false;
    }
  }

  // ── Treatment Templates ──
  function saveTemplate() {
    if (!templateName.trim()) { showToast('Enter a template name', 'error'); return; }
    const newTemplate = {
      id: Date.now().toString(),
      name: templateName.trim(),
      treatmentFees: { ...treatmentFees },
      consultationFee,
    };
    const updated = [...templates, newTemplate];
    setTemplates(updated);
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
    setTemplateName('');
    setShowTemplateInput(false);
    showToast(`Template "${newTemplate.name}" saved`, 'success');
  }

  function loadTemplate(tpl) {
    const normalized = {};
    Object.entries(tpl.treatmentFees || {}).forEach(([k, v]) => { normalized[k] = normalizeTreatmentFee(v, k); });
    setTreatmentFees(normalized);
    if (tpl.consultationFee) setConsultationFee(tpl.consultationFee);
    setShowTemplateLoad(false);
    showToast(`Template "${tpl.name}" loaded`, 'success');
  }

  function deleteTemplate(id) {
    const updated = templates.filter(t => t.id !== id);
    setTemplates(updated);
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
  }

  // ── Rx Templates ──
  function saveRxTemplate() {
    if (!rxTemplateName.trim()) { showToast('Enter a preset name', 'error'); return; }
    const newTemplate = {
      id: Date.now().toString(),
      name: rxTemplateName.trim(),
      medicines: [...form.medicines],
      advice: [...form.adviceSelected],
      diet: [],
      followUp: form.followUpDate || null
    };
    const updated = [...rxTemplates, newTemplate];
    setRxTemplates(updated);
    localStorage.setItem(RX_TEMPLATES_KEY, JSON.stringify(updated));
    setRxTemplateName('');
    setShowRxTemplateInput(false);
    showToast(`Preset "${newTemplate.name}" saved`, 'success');
  }

  function loadRxTemplate(tpl) {
    setForm(f => ({
      ...f,
      medicines: tpl.medicines && tpl.medicines.length > 0 ? [...tpl.medicines] : f.medicines,
      adviceSelected: tpl.advice && tpl.advice.length > 0 ? [...tpl.advice] : f.adviceSelected,
      followUpDate: tpl.followUp || f.followUpDate
    }));
    setShowRxTemplateLoad(false);
    showToast(`Preset "${tpl.name}" loaded`, 'success');
  }

  function deleteRxTemplate(id) {
    const updated = rxTemplates.filter(t => t.id !== id);
    setRxTemplates(updated);
    localStorage.setItem(RX_TEMPLATES_KEY, JSON.stringify(updated));
    showToast('Preset deleted', 'info');
  }

  // ── Salt tap-to-add ──
  function toggleSalt(salt) {
    const existing = form.medicines.findIndex(m => m.name === salt);
    if (existing >= 0) {
      setForm(f => ({ ...f, medicines: f.medicines.filter((_, i) => i !== existing) }));
    } else {
      setForm(f => ({ ...f, medicines: [...f.medicines, { name: salt, dosage: '\u2014', frequency: '', duration: '', timing: 'after', rate: medicineSettings?.salts?.[salt]?.price || 0 }] }));
    }
  }

  function loadMedicineTemplate(tpl) {
    const existingNames = new Set(form.medicines.map(m => m.name));
    const newMeds = tpl.medicines
      .filter(m => m.name && !existingNames.has(m.name))
      .map(m => ({ name: m.name, dosage: m.dosage || '\u2014', frequency: m.frequency || '', duration: m.duration || '', timing: m.timing || 'after', rate: m.rate || 0 }));
    if (newMeds.length === 0) { showToast('All medicines already added', 'info'); return; }
    showToast(`Loaded "${tpl.name}" (${newMeds.length} medicines)`, 'success');
    setForm(f => ({ ...f, medicines: [...f.medicines, ...newMeds] }));
  }

  async function saveMedicineTemplate() {
    if (form.medicines.length === 0) {
      showToast('Add medicines before saving a quick template', 'error');
      return;
    }
    if (!medicineTemplateName.trim()) {
      showToast('Enter a medicine template name', 'error');
      return;
    }

    const newTemplate = {
      id: `tpl_${Date.now()}`,
      name: medicineTemplateName.trim(),
      medicines: form.medicines
        .map(m => ({
          name: m.name || '',
          dosage: m.dosage || '',
          frequency: m.frequency || '',
          duration: m.duration || '',
          timing: m.timing || 'after',
          rate: m.rate || 0,
        }))
        .filter(m => m.name),
    };

    if (newTemplate.medicines.length === 0) {
      showToast('Add at least one named medicine', 'error');
      return;
    }

    setSavingMedicineTemplate(true);
    try {
      const nextTemplates = [...medicineTemplates, newTemplate];
      const nextSettings = {
        ...medicineSettings,
        usage: medicineUsage || medicineSettings.usage || {},
        templates: nextTemplates,
      };
      const res = await apiFetch('/api/dashboard/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'medicines', value: nextSettings }),
      });
      if (!res.ok) throw new Error('Failed to save medicine template');
      setMedicineSettings(nextSettings);
      setMedicineTemplates(nextTemplates);
      setMedicineTemplateName('');
      setShowMedicineTemplateInput(false);
      showToast(`Medicine template "${newTemplate.name}" saved`, 'success');
    } catch {
      showToast('Failed to save medicine template', 'error');
    } finally {
      setSavingMedicineTemplate(false);
    }
  }

  async function saveRatings() {
    const patientId = patientProfile?.id || appointmentMeta?.patient_id || result?.patient_id;
    const appointmentId = result?.appointment_id;
    if (!patientId || !appointmentId) { showToast('No patient selected — cannot save ratings', 'error'); return; }
    setSavingRatings(true);
    try {
      const res = await fetch('/api/dashboard/patient-reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_id: patientId, appointment_id: appointmentId, ratings: patientRatings, notes: reviewNotes }),
      });
      if (res.ok) {
        showToast('Review saved', 'success');
        invalidateFetchCache('patient-reviews');
      } else showToast('Failed to save review', 'error');
    } catch {
      showToast('Network error', 'error');
    } finally {
      setSavingRatings(false);
    }
  }

  async function sendPaymentLink() {
    const phone = patientProfile?.phone || appointmentMeta?.patient_phone || withPhonePrefix(form.patientPhone);
    if (!phone) { showToast('No patient phone number', 'error'); return; }
    setSendingPaymentLink(true);
    try {
      const dueAmount = totalFees - paidAmount;
      const payAmount = dueAmount > 0 ? dueAmount : totalFees;
      const link = upiDeepLink(payAmount, Date.now().toString(36), `${form.patientName} - ${form.diagnosis?.slice(0, 30) || 'Payment'}`);
      const waId = phone.startsWith('+') ? phone.slice(1) : phone;
      const res = await fetch('/api/dashboard/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: waId,
          template: 'payment_reminder',
          params: [form.patientName || 'Patient', `₹${payAmount.toLocaleString('en-IN')}`, link],
        }),
      });
      if (res.ok) {
        showToast('Payment link sent on WhatsApp', 'success');
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to send', 'error');
      }
    } catch {
      showToast('Network error', 'error');
    } finally {
      setSendingPaymentLink(false);
    }
  }

  const filteredSalts = saltSearch.trim().length >= 1
    ? medicineList.filter(s => s.toLowerCase().includes(saltSearch.toLowerCase()))
    : medicineList;

  async function uploadMediaFiles(files, targetAppointmentId) {
    if (!targetAppointmentId || files.length === 0) return { uploaded: 0, failed: files.length };

    setUploadingMedia(true);
    const uploadedFiles = new Set();
    const uploadedKeys = [];

    try {
      for (const file of files) {
        try {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('appointmentId', targetAppointmentId);
          if (mediaTag) formData.append('clinicalTag', mediaTag);

          const mediaRes = await apiFetch('/api/dashboard/media', {
            method: 'POST',
            body: formData,
          });
          const mediaData = await mediaRes.json();

          if (mediaRes.ok) {
            uploadedFiles.add(file);
            if (mediaData.key) uploadedKeys.push(mediaData.key);
          } else {
            console.error('[MEDIA] Upload failed:', mediaData);
            showToast(`Upload failed for ${file.name}: ${mediaData.error || 'Unknown error'}`, 'error', { duration: 7000 });
          }
        } catch (mediaErr) {
          console.error('[MEDIA] Upload network error:', mediaErr);
          showToast(`Upload failed for ${file.name}`, 'error', { duration: 7000 });
        }
      }
    } finally {
      if (uploadedFiles.size > 0) {
        setMediaFiles(prev => prev.filter(file => !uploadedFiles.has(file)));
      }
      if (uploadedKeys.length > 0) {
        setAppointmentMeta(prev => prev
          ? { ...prev, chit_media: [...(Array.isArray(prev.chit_media) ? prev.chit_media : []), ...uploadedKeys] }
          : prev);
      }
      setUploadingMedia(false);
    }

    const uploaded = uploadedFiles.size;
    if (uploaded > 0) {
      showToast(`${uploaded} attachment${uploaded === 1 ? '' : 's'} uploaded`, 'success');
    }
    return { uploaded, failed: files.length - uploaded };
  }

  async function handleMediaUpload(e) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    console.log('[MEDIA] Files selected:', files.map(f => ({ name: f.name, size: f.size, type: f.type })));
    try {
      setMediaFiles(prev => [...prev, ...files]);
      const targetAppointmentId = appointmentMeta?.id || appointmentId;
      if (targetAppointmentId) {
        showToast(`Uploading ${files.length} attachment${files.length === 1 ? '' : 's'}...`, 'info');
        await uploadMediaFiles(files, targetAppointmentId);
      } else {
        showToast(`${files.length} attachment${files.length === 1 ? '' : 's'} queued. Save the visit to upload.`, 'info');
      }
    } catch (err) {
      console.error('[MEDIA] Error adding files:', err);
      showToast('Failed to add media', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }

  async function handleCameraCapture(file) {
    setMediaFiles(prev => [...prev, file]);
    const targetAppointmentId = appointmentMeta?.id || appointmentId;
    if (targetAppointmentId) {
      showToast('Uploading captured photo...', 'info');
      await uploadMediaFiles([file], targetAppointmentId);
    } else {
      showToast('Photo queued. Save the visit to upload.', 'success');
    }
  }

  function removeMediaFile(idx) {
    setMediaFiles(prev => prev.filter((_, i) => i !== idx));
  }

  function addMedicine() {
    setForm(f => ({ ...f, medicines: [...f.medicines, { name: '', dosage: '', frequency: '', duration: '', timing: 'after', rate: 0 }] }));
  }
  function updateMedicine(idx, field, value) {
    setForm(f => { const meds = [...f.medicines]; meds[idx] = { ...meds[idx], [field]: value }; return { ...f, medicines: meds }; });
  }
  function removeMedicine(idx) {
    setForm(f => ({ ...f, medicines: f.medicines.filter((_, i) => i !== idx) }));
  }

  function validate() {
    setErrors({});
    return true;
  }

  async function handleSubmit(e) {
    e?.preventDefault?.();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const mappedTreatments = selectedTreatments.map(id => getTreatmentName(id));
      const primaryTreatment = mappedTreatments[0] || form.treatment || 'Consultation';
      const walkInAge = form.patientAge ? parseInt(form.patientAge, 10) : undefined;
      const paymentPayload = {
        paymentStatus,
        paidAmount,
        paymentMethod: paymentStatus === 'paid' || paymentStatus === 'partial' ? paymentMethod : undefined,
        transactionId: transactionId.trim() || undefined,
      };

      const payload = appointmentId
        ? {
            mode: visitMode,
            appointmentId,
            treatment: primaryTreatment,
            treatments: mappedTreatments,
            treatmentFees,
            diagnosis: cleanOptionalText(form.diagnosis),
            medicines: form.medicines.filter(m => cleanOptionalText(m?.name)),
            consultationFee,
            treatmentCharges: computedTreatmentCharges,
            medicineCharges: Number(form.medicineCharges) || 0,
            notes: cleanOptionalText(form.notes),
            followUpDate: form.followUpDate || undefined,
            followUpInstructions: cleanOptionalText(form.followUpInstructions),
            advice_selected: form.adviceSelected,
            diagnosis_selected: form.diagnosisSelected,
            tooth_diagnoses: form.toothDiagnoses,
            status: isEdit ? undefined : 'completed',
            chiefComplaint: cleanOptionalText(form.chiefComplaint),
            generalExamination: cleanOptionalText(form.generalExamination),
            extraOralExamination: cleanOptionalText(form.extraOralExamination),
            ...paymentPayload,
          }
        : {
            mode: VISIT_MODES.CREATE_WALK_IN,
            patient_id: patientProfile?.id || undefined,
            patient_name: form.patientName.trim() || patientProfile?.name || 'Walk-in Patient',
            patient_phone: form.patientPhone ? `+91${form.patientPhone}` : undefined,
            patient_age: walkInAge,
            patient_sex: form.patientSex || undefined,
            patient_location: cleanOptionalText(form.patientLocation),
            treatment: primaryTreatment,
            treatments: mappedTreatments,
            treatmentFees,
            consultationFee,
            treatmentCharges: computedTreatmentCharges,
            medicineCharges: Number(form.medicineCharges) || 0,
            diagnosis: cleanOptionalText(form.diagnosis),
            chiefComplaint: cleanOptionalText(form.chiefComplaint),
            generalExamination: cleanOptionalText(form.generalExamination),
            extraOralExamination: cleanOptionalText(form.extraOralExamination),
            medicines: form.medicines.filter(m => cleanOptionalText(m?.name)),
            followUpDate: form.followUpDate || undefined,
            followUpInstructions: cleanOptionalText(form.followUpInstructions),
            advice_selected: form.adviceSelected,
            diagnosis_selected: form.diagnosisSelected,
            tooth_diagnoses: form.toothDiagnoses,
            notes: cleanOptionalText(form.notes),
            ...paymentPayload,
          };

      const res = await apiFetch('/api/dashboard/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to log visit', 'error');
        if (mediaFiles.length > 0) {
          showToast('Visit was not saved, so queued attachments were not uploaded', 'info', { duration: 7000 });
        }
        return;
      }

      // Post-save: medical history + media upload (failures don't block success)
      const patientIdForHistory = patientProfile?.id || appointmentMeta?.patient_id || data.appointment?.patient_id;
      if (patientIdForHistory) {
        const mhPayload = {};
        if (medicalHistory.allergies) mhPayload.allergies = medicalHistory.allergies;
        if (medicalHistory.chronicConditions) mhPayload.chronicConditions = medicalHistory.chronicConditions;
        if (medicalHistory.bloodGroup) mhPayload.bloodGroup = medicalHistory.bloodGroup;
        if (medicalHistory.bp) mhPayload.bp = medicalHistory.bp;
        if (medicalHistory.weight) mhPayload.weight = medicalHistory.weight;
        if (medicalHistory.medications) mhPayload.medications = medicalHistory.medications;
        if (medicalHistory.habits && Object.keys(medicalHistory.habits).length > 0) mhPayload.habits = medicalHistory.habits;
        if (medicalHistory.address) mhPayload.address = medicalHistory.address;
        if (medicalHistory.occupation) mhPayload.occupation = medicalHistory.occupation;
        if (medicalHistory.dentalHistory) mhPayload.dentalHistory = medicalHistory.dentalHistory;
        if (medicalHistory.familyHistory) mhPayload.familyHistory = medicalHistory.familyHistory;
        if (Object.keys(mhPayload).length > 0) {
          try {
            const mhRes = await fetch(`/api/dashboard/patients/${patientIdForHistory}/medical-history`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(mhPayload),
            });
            if (!mhRes.ok) console.error('[VISIT] Medical history save failed');
          } catch (mhErr) {
            console.error('[VISIT] Medical history network error:', mhErr);
          }
        }
      }

      const appointmentIdForMedia = data.appointment?.id || appointmentId;
      if (appointmentIdForMedia && mediaFiles.length > 0) {
        await uploadMediaFiles(mediaFiles, appointmentIdForMedia);
      }

      localStorage.removeItem(draftKey);
      const appointmentIdForResult = data.appointment?.id || appointmentId;
      setResult({ patient_name: form.patientName, treatment: primaryTreatment, appointment_id: appointmentIdForResult, patient_id: data.appointment?.patient_id || patientProfile?.id });
      setFormDirty(false);
      const cachedPatientId = data.appointment?.patient_id || patientProfile?.id || appointmentMeta?.patient_id;
      if (cachedPatientId) invalidateFetchCache(`/api/dashboard/patients/${cachedPatientId}`);

      // Refresh patient profile from server so age/sex/phone display correctly
      if (!patientProfile?.id && data.appointment?.patient_id) {
        fetch(`/api/dashboard/patients/${data.appointment.patient_id}`)
          .then(r => r.json())
          .then(pData => {
            if (pData.patient) {
              setPatientProfile(pData.patient);
              setForm(f => ({
                ...f,
                patientPhone: (pData.patient.phone || '').replace(/\D/g, ''),
                patientAge: pData.patient.age?.toString() || '',
                patientSex: pData.patient.sex || '',
                patientLocation: pData.patient.location || '',
              }));
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error('[VISIT] Submit error:', err);
      showToast('Network error — could not save visit', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setForm({ patientName: '', patientPhone: '', patientAge: '', patientSex: '', patientLocation: '', treatment: '', consultationFee: '', treatmentCharges: '', medicineCharges: 0, diagnosis: '', medicines: [], followUpDate: '', followUpInstructions: '', notes: '', adviceSelected: [], diagnosisSelected: [], toothDiagnoses: [], chiefComplaint: '', generalExamination: '', extraOralExamination: '' });
    setTreatmentFees({});
    setConsultationFee(CONSULTATION_DEFAULT);
    setPatientProfile(null);
    setAppointmentMeta(null);
    setPatientVisits([]);
    setPatientMessages([]);
    setPatientFamily([]);
    setMedicalHistory({ allergies: '', chronicConditions: '', bloodGroup: '', bp: '', weight: '', medications: '', habits: {}, address: '', occupation: '', dentalHistory: '', familyHistory: '' });
    setResult(null);
    setActiveStep(1);
    setErrors({});
    setMediaFiles([]);
    setSymptomInput('');
    setShowCustomLocation(false);
    setShowTemplateInput(false);
    setShowTemplateLoad(false);
    setTemplateName('');
    setDraftRestored(false);
    setDraftAvailable(false);
    setSaltSearch('');
    setPatientRatings({});
    setReviewNotes('');
    setPaymentStatus('pending');
    setPaymentMethod('');
    setTransactionId('');
  }

  function getFilePreview(file) {
    if (file.type?.startsWith('image/')) {
      return URL.createObjectURL(file);
    }
    return null;
  }

  function getFileIcon(file) {
    if (file.type?.startsWith('image/')) return '🖼️';
    if (file.type?.startsWith('audio/')) return '🎵';
    if (file.type?.startsWith('video/')) return '🎬';
    return '📎';
  }

  function getSignedUrl(key) {
    return `/api/dashboard/media/signed?key=${encodeURIComponent(key)}`;
  }

  // ── Mode A: No patient selected — Patient Selection ──
  if (!patientProfile && !appointmentId) {
    return (
      <div className="space-y-6 pb-24 lg:pb-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-800 pb-5">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">New Visit</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Select an existing patient or register a walk-in</p>
          </div>
          <button type="button" onClick={() => setShowWalkInDrawer(true)}
            className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap">
            + Register Walk-in
          </button>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" value={form.patientName}
              onChange={e => setForm(f => ({ ...f, patientName: e.target.value }))}
              placeholder="Search patient by name or phone..."
              className="w-full h-10 pl-10 pr-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors" />
            {searchState === 'searching' && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <div className="w-4 h-4 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin" />
              </div>
            )}
          </div>

          {(() => {
            const query = (form.patientName || '').trim();
            const list = query.length >= 2 ? searchResults : recentPatients;
            const heading = query.length >= 2 ? 'Search Results' : 'Recent Patients';
            if (list.length === 0) {
              if (query.length >= 2 && searchState !== 'searching') {
                const isDigits = /^\d{3,}$/.test(query);
                return (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/50">
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      No patient found matching <span className="font-semibold text-gray-900 dark:text-gray-100">“{query}”</span>.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setWalkInPrefill(isDigits ? { name: '', phone: query } : { name: query, phone: '' });
                        setShowWalkInDrawer(true);
                      }}
                      className="h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Register walk-in “{query}”</span>
                    </button>
                  </div>
                );
              }
              return (
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  Loading patients or click + Register Walk-in for a new patient.
                </p>
              );
            }
            return (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">{heading}</p>
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden">
                  {list.slice(0, 10).map(p => (
                    <button key={p.id} type="button" onClick={() => selectPatient(p)}
                      className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors flex items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs font-semibold text-gray-700 dark:text-gray-200 shrink-0">
                          {(p.name || '?')[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{p.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">{p.phone || 'No phone'}{p.age ? ` · ${p.age} yrs` : ''}</p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0">Start Visit →</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {showWalkInDrawer && (
          <WalkInDrawer
            initialName={walkInPrefill.name}
            initialPhone={walkInPrefill.phone}
            onComplete={(p) => { setWalkInPrefill({ name: '', phone: '' }); return handleWalkInComplete(p); }}
            onClose={() => { setShowWalkInDrawer(false); setWalkInPrefill({ name: '', phone: '' }); }}
          />
        )}
      </div>
    );
  }

  // ── Result (post-save) Screen ──
  if (result) {
    const hasPatientForReview = Boolean(patientProfile?.id || appointmentMeta?.patient_id || result?.patient_id);
    const ratedCount = RATING_CATEGORIES.filter(c => (patientRatings[c.key] || 0) > 0).length;

    return (
      <div className="max-w-3xl mx-auto py-4 sm:py-6 space-y-5">
        {/* Summary & Quick Actions Card */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 tracking-tight">
                    {isEdit ? 'Visit Updated Successfully' : 'Visit Logged Successfully'}
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                    Completed
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                  <span className="font-semibold text-gray-800 dark:text-gray-200">{result.patient_name || 'Walk-in Patient'}</span>
                  <span className="mx-1.5 text-gray-300 dark:text-gray-600">·</span>
                  <span>{result.treatment || 'Consultation'}</span>
                  {Number(result.fees) > 0 && (
                    <>
                      <span className="mx-1.5 text-gray-300 dark:text-gray-600">·</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200">₹{Number(result.fees).toLocaleString('en-IN')}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isEdit ? (
                <button
                  type="button"
                  onClick={() => router.push(`/dashboard/patients/${searchParams.get('patientId') || ''}`)}
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold rounded-xl hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Patient
                </button>
              ) : appointmentId ? (
                <button
                  type="button"
                  onClick={() => router.push(returnTo === 'queue' ? '/dashboard/queue' : '/dashboard/appointments')}
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold rounded-xl hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to {returnTo === 'queue' ? 'Queue' : 'Appointments'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => router.push('/dashboard')}
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 text-xs font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  >
                    Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold rounded-xl hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Walk-in Visit
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const id = result.appointment_id;
                  if (!id) { showToast('No appointment ID — cannot generate prescription', 'error'); return; }
                  const res = await apiFetch(`/api/dashboard/visits/${id}/prescription`, { method: 'POST' });
                  const data = await res.json();
                  if (res.ok && data.url) {
                    showToast('PDF generated successfully', 'success');
                    window.open(data.url, '_blank');
                  } else {
                    showToast(data.error || 'Failed to generate prescription', 'error');
                  }
                } catch {
                  showToast('Network error', 'error');
                }
              }}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Prescription
            </button>

            <button
              type="button"
              onClick={async () => {
                if (compiling) return;
                setCompiling(true);
                try {
                  const id = result.appointment_id;
                  if (!id) { showToast('No appointment ID', 'error'); setCompiling(false); return; }
                  showToast('Compiling document with images...', 'info', { duration: 8000 });
                  const res = await apiFetch(`/api/dashboard/visits/${id}/compile`, { method: 'POST' });
                  const data = await res.json();
                  if (res.ok && data.url) {
                    showToast('PDF compiled — opening in new tab', 'success', { duration: 4000 });
                    window.open(data.url, '_blank');
                    showToast('Sending to patient via WhatsApp...', 'info', { duration: 6000 });
                    const sendRes = await apiFetch(`/api/dashboard/visits/${id}/compile/send`, { method: 'POST' });
                    const sendData = await sendRes.json();
                    if (sendRes.ok && sendData.success) {
                      showToast('Document sent to patient on WhatsApp', 'success');
                    } else if (sendData.url) {
                      showToast('PDF ready but WhatsApp send failed. Share the link manually.', 'info');
                    } else {
                      showToast('Document compiled but could not send via WhatsApp.', 'info');
                    }
                  } else {
                    showToast(data.error || 'Failed to compile document', 'error');
                  }
                } catch (err) {
                  showToast('Network error: ' + (err.message || 'Could not compile'), 'error');
                } finally {
                  setCompiling(false);
                }
              }}
              disabled={compiling}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white text-xs font-semibold transition-colors disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {compiling ? 'Compiling...' : 'Compile & Send'}
            </button>

            <button
              type="button"
              onClick={async () => {
                setSendingReviewLink(true);
                try {
                  const waId = appointmentMeta?.patient_phone?.startsWith('+') ? appointmentMeta.patient_phone.slice(1) : appointmentMeta?.patient_phone || '';
                  const sendReview = async (id) => {
                    const res = await fetch('/api/dashboard/send-whatsapp', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        to: id,
                        template: 'feedback_request',
                        params: [result?.patient_name || 'Patient', activeClinic?.name || CLINIC.name],
                      }),
                    });
                    if (res.ok) showToast('Google review link sent on WhatsApp', 'success');
                    else {
                      const err = await res.json();
                      showToast(err.error || 'Failed to send', 'error');
                    }
                  };
                  if (!waId && form.patientPhone) {
                    const p = withPhonePrefix(form.patientPhone);
                    const cleanWaId = p.startsWith('+') ? p.slice(1) : p;
                    if (cleanWaId) {
                      await sendReview(cleanWaId);
                      setSendingReviewLink(false);
                      return;
                    }
                  }
                  if (waId) {
                    await sendReview(waId);
                  } else {
                    showToast('No phone number available', 'error');
                  }
                } catch { showToast('Network error', 'error'); }
                setSendingReviewLink(false);
              }}
              disabled={sendingReviewLink}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100/80 dark:hover:bg-amber-900/40 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M21.35 11.1H12v3h5.46c-.69 2.01-2.43 3.46-4.96 3.46-3.04 0-5.5-2.46-5.5-5.5s2.46-5.5 5.5-5.5c1.46 0 2.68.53 3.67 1.42l2.52-2.52C16.87 3.96 14.57 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c4.54 0 8.29-3.22 8.99-7.5l.36-2.4z" /></svg>
              {sendingReviewLink ? 'Sending...' : 'Send Google Review'}
            </button>
          </div>
        </div>

        {/* Doctor's Patient Review Card */}
        {hasPatientForReview && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Patient Review</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">Internal feedback &amp; notes ({ratedCount}/{RATING_CATEGORIES.length} rated)</p>
              </div>
              <button
                type="button"
                onClick={saveRatings}
                disabled={savingRatings}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingRatings ? 'Saving...' : 'Save Review'}
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {RATING_CATEGORIES.map(cat => {
                  const val = patientRatings[cat.key] || 0;
                  return (
                    <div key={cat.key} className="flex items-center justify-between gap-2 py-1 border-b border-gray-100 dark:border-gray-800/70 last:border-0 sm:[&:nth-last-child(-n+2)]:border-0">
                      <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">{cat.label}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setPatientRatings(prev => ({ ...prev, [cat.key]: (prev[cat.key] || 0) === star ? 0 : star }))}
                            className={`w-5 h-5 flex items-center justify-center rounded transition-transform hover:scale-110 active:scale-95 cursor-pointer ${
                              val >= star ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'
                            }`}
                          >
                            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                          </button>
                        ))}
                        <span className="ml-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400 w-6 text-right">
                          {val}/5
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                  Doctor&apos;s Visit Notes <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
                </label>
                <textarea
                  value={reviewNotes}
                  onChange={e => setReviewNotes(e.target.value)}
                  placeholder="Add internal notes about this patient visit..."
                  rows={2}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/60 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
  const toothChartProps = { diagnosisOptions, form, stableSetSelectedTooth, selectedTooth, handleQuickDiagnosis, handleToothEntryUpdate, appointmentId, appointmentMeta };
  const mediaProps = { fileInputRef, handleMediaUpload, uploadingMedia, setShowCamera, galleryInputRef, mediaFiles, getFilePreview, getFileIcon, removeMediaFile, mediaTag, setMediaTag };
  const currentAppointmentMedia = Array.isArray(appointmentMeta?.chit_media) ? appointmentMeta.chit_media : [];
  const previousVisitMediaGroups = (patientVisits || [])
    .filter(visit => visit.id !== appointmentId && Array.isArray(visit.chit_media) && visit.chit_media.length > 0)
    .map(visit => ({
      id: visit.id,
      title: visit.status === 'completed' ? 'Previous Visit' : 'Scheduled Visit',
      date: visit.date,
      media: visit.chit_media,
    }));
  const prescriptionProps = { rxTemplates, loadRxTemplate, deleteRxTemplate, showRxTemplateInput, setShowRxTemplateInput, form, setForm, rxTemplateName, setRxTemplateName, saveRxTemplate, saltSearch, setSaltSearch, filteredSalts, toggleSalt, addMedicine, removeMedicine, updateMedicine, FREQUENCY_OPTIONS, DURATION_OPTIONS, TIMING_OPTIONS, medicineUsage, medicineTemplates, loadMedicineTemplate, showMedicineTemplateInput, setShowMedicineTemplateInput, medicineTemplateName, setMedicineTemplateName, saveMedicineTemplate, savingMedicineTemplate };
  const adviceProps = { adviceOptions, form, setForm };

  const layout = visitLayout
    ? normalizeVisitLayout(visitLayout, DEFAULT_VISIT_LAYOUT)
    : DEFAULT_VISIT_LAYOUT;
  const leftSections = Array.isArray(layout?.leftColumn)
    ? layout.leftColumn.filter(s => s && s.enabled)
    : [];
  const rightSections = Array.isArray(layout?.rightColumn)
    ? layout.rightColumn.filter(s => s && (s.enabled || s.id === 'contextSidebar'))
    : [];

  const SECTIONS = {
    chiefComplaint: () => (
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
          Chief Complaint
        </label>
        <textarea value={form.chiefComplaint} onChange={e => setForm(f => ({ ...f, chiefComplaint: e.target.value }))}
          rows={Math.min(3, Math.max(1, (form.chiefComplaint || '').split('\n').length))}
          className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm leading-6 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-none placeholder-gray-400"
          placeholder="e.g. Pain in upper left back tooth region since 4 days..." />
      </div>
    ),

    medicalHistory: () => patientProfile && (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6 space-y-3">
        {(medicalHistory.allergies || medicalHistory.chronicConditions || medicalHistory.bloodGroup || medicalHistory.bp || medicalHistory.weight || medicalHistory.medications) && (
          <div className="border border-gray-100 dark:border-gray-800 rounded-xl bg-gray-50/30 dark:bg-gray-900/10 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setShowMedicalSummary(!showMedicalSummary)}
              className="flex items-center justify-between w-full px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-gray-800 dark:text-gray-200">Medical History</span>
                {medicalHistory.allergies && (
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-300 rounded-full animate-pulse">Allergies</span>
                )}
              </div>
              {showMedicalSummary ? (
                <ChevronDown className="w-4 h-4 text-gray-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-400" />
              )}
            </button>
            {showMedicalSummary && (
              <div className="px-4 pb-4 border-t border-gray-100 dark:border-gray-800 pt-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  {medicalHistory.allergies && (
                    <div className="bg-red-50/50 dark:bg-red-950/10 p-2.5 rounded-lg border border-red-100/50 dark:border-red-900/20">
                      <span className="block text-[10px] font-bold text-red-500 uppercase tracking-wider mb-0.5">Allergies</span>
                      <p className="text-red-950 dark:text-red-300 font-medium">{medicalHistory.allergies}</p>
                    </div>
                  )}
                  {medicalHistory.chronicConditions && (
                    <div className="bg-amber-50/50 dark:bg-amber-950/10 p-2.5 rounded-lg border border-amber-100/50 dark:border-amber-900/20">
                      <span className="block text-[10px] font-bold text-amber-500 uppercase tracking-wider mb-0.5">Conditions</span>
                      <p className="text-amber-950 dark:text-amber-300 font-medium">{medicalHistory.chronicConditions}</p>
                    </div>
                  )}
                  {medicalHistory.medications && (
                    <div className="bg-blue-50/50 dark:bg-blue-950/10 p-2.5 rounded-lg border border-blue-100/50 dark:border-blue-900/20 md:col-span-2">
                      <span className="block text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-0.5">Current Medications</span>
                      <p className="text-blue-950 dark:text-blue-300 font-medium">{medicalHistory.medications}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2 col-span-1 md:col-span-2">
                    {medicalHistory.bloodGroup && (
                      <div className="bg-gray-100/30 dark:bg-gray-800/40 p-2 rounded-lg text-center">
                        <span className="block text-[9px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-0.5">Blood Group</span>
                        <p className="text-gray-900 dark:text-gray-100 font-bold">{medicalHistory.bloodGroup}</p>
                      </div>
                    )}
                    {medicalHistory.bp && (
                      <div className="bg-gray-100/30 dark:bg-gray-800/40 p-2 rounded-lg text-center">
                        <span className="block text-[9px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-0.5">BP</span>
                        <p className="text-gray-900 dark:text-gray-100 font-bold">{medicalHistory.bp}</p>
                      </div>
                    )}
                    {medicalHistory.weight && (
                      <div className="bg-gray-100/30 dark:bg-gray-800/40 p-2 rounded-lg text-center">
                        <span className="block text-[9px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-0.5">Weight</span>
                        <p className="text-gray-900 dark:text-gray-100 font-bold">{medicalHistory.weight}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        {medicalHistory.dentalHistory && (
          <div className="border border-gray-100 dark:border-gray-800 rounded-xl bg-gray-50/30 dark:bg-gray-900/10 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setShowDentalSummary(!showDentalSummary)}
              className="flex items-center justify-between w-full px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
            >
              <span className="text-base font-bold text-gray-800 dark:text-gray-200">Dental History</span>
              {showDentalSummary ? (
                <ChevronDown className="w-4 h-4 text-gray-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-400" />
              )}
            </button>
            {showDentalSummary && (
              <div className="px-4 pb-4 border-t border-gray-100 dark:border-gray-800 pt-3 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                {medicalHistory.dentalHistory}
              </div>
            )}
          </div>
        )}
      </div>
    ),

    toothChart: () => (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <h2 className="text-xl font-bold leading-7 text-gray-900 dark:text-gray-100 mb-3">Tooth Chart</h2>
        <ToothChartCard toothChartProps={toothChartProps} />
      </div>
    ),

    findings: () => (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <Findings
          toothDiagnoses={form.toothDiagnoses}
          onToothSelect={(t) => { setSelectedTooth(t); }}
        />
        <VisitNotesCard
          value={form.notes}
          onChange={(value) => setForm(f => ({ ...f, notes: value }))}
        />
      </div>
    ),

    overallDiagnosis: () => (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <h3 className="text-xl font-bold leading-7 text-gray-900 dark:text-gray-100 mb-3">Diagnosis</h3>
        <input type="text" value={form.diagnosis} onChange={e => setForm(f => ({ ...f, diagnosis: e.target.value }))}
          className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-base leading-7 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:focus:ring-emerald-800 transition-all placeholder-gray-400"
          placeholder="Overall diagnosis — e.g. Generalized chronic periodontitis with focal carious lesions" />
        <div className="mt-3">
          <ProvisionalDiagnosisCard
            diagnosisOptions={diagnosisOptions}
            selectedDiagnoses={form.diagnosisSelected}
            onToggleDiagnosis={toggleDiagnosisOption}
            showNotes={false}
          />
        </div>
      </div>
    ),

    treatmentPlan: () => patientProfile && (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <h3 className="text-xl font-bold leading-7 text-gray-900 dark:text-gray-100 mb-3">Treatment Plan</h3>
        {(() => {
          const perTooth = form.toothDiagnoses.filter(e => e.diagnoses?.length > 0 || e.treatment);
          const toothTreatmentIds = new Set(form.toothDiagnoses.filter(e => e.treatment).map(e => e.treatment));
          const general = selectedTreatments.filter(t => !toothTreatmentIds.has(t));
          if (perTooth.length === 0 && general.length === 0) {
            return <p className="text-base leading-7 text-gray-400 dark:text-gray-500 italic">No procedures planned yet.</p>;
          }
          return (
            <div className="space-y-3">
              {perTooth.map(e => (
                <div key={e.tooth} className="flex items-start gap-3">
                  <span className="text-xl shrink-0 mt-0.5">🦷</span>
                  <div className="flex-1">
                    <span className="text-lg font-bold leading-7 text-gray-900 dark:text-gray-100">Tooth {e.tooth}</span>
                    {e.diagnoses?.length > 0 && (
                      <div className="mt-1">
                        <span className="text-sm font-bold leading-6 text-gray-600 dark:text-gray-300 uppercase tracking-wide">Diagnosis</span>
                        <div className="ml-3 mt-0.5 space-y-0.5">
                          {e.diagnoses.map((d, di) => (
                            <p key={di} className="text-base leading-7 text-gray-700 dark:text-gray-300">• {d}</p>
                          ))}
                        </div>
                      </div>
                    )}
                    {e.treatment && (
                      <div className="mt-1">
                        <span className="text-sm font-bold leading-6 text-gray-600 dark:text-gray-300 uppercase tracking-wide">Planned</span>
                        <div className="ml-3 mt-0.5">
                          <p className="text-base leading-7 text-emerald-700 dark:text-emerald-300 font-semibold">• {getTreatmentName(e.treatment)}{e.surface ? ` (${e.surface})` : ''}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {general.length > 0 && (
                <div className="flex items-start gap-3">
                  <span className="text-xl shrink-0 mt-0.5">🌐</span>
                  <div className="flex-1">
                    <span className="text-lg font-bold leading-7 text-gray-900 dark:text-gray-100">General</span>
                    <div className="mt-1 ml-3 space-y-0.5">
                      {general.map(g => (
                        <p key={g} className="text-base leading-7 text-emerald-700 dark:text-emerald-300 font-semibold">• {getTreatmentName(g)}</p>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    ),

    examination: () => patientProfile && (() => {
      const hasContent = form.generalExamination || form.extraOralExamination;
      const isOpen = examinationOpen === true || (examinationOpen === null && hasContent);
      return (
        <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
          <button type="button" onClick={() => setExaminationOpen(prev => prev === null ? false : !prev)}
            className="flex items-center gap-2 w-full text-left mb-3">
            {isOpen
              ? <ChevronDown className="w-4 h-4 text-gray-400" />
              : <ChevronRight className="w-4 h-4 text-gray-400" />
            }
            <h3 className="text-xl font-bold leading-7 text-gray-900 dark:text-gray-100">Examination</h3>
          </button>
          {isOpen && (
            <div className="space-y-3">
              <textarea value={form.generalExamination} onChange={e => setForm(f => ({ ...f, generalExamination: e.target.value }))}
                rows={2} className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-base leading-7 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 transition-all resize-none placeholder-gray-400"
                placeholder="General Examination — e.g. Extraoral: no swelling, TMJ normal. Intraoral: poor OH, generalized calculus..." />
              <textarea value={form.extraOralExamination} onChange={e => setForm(f => ({ ...f, extraOralExamination: e.target.value }))}
                rows={2} className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-base leading-7 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 transition-all resize-none placeholder-gray-400"
                placeholder="Extra-Oral — e.g. Facial asymmetry, lymphadenopathy, TMJ tenderness..." />
            </div>
          )}
        </div>
      );
    })(),

    prescription: () => (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <PrescriptionCard prescriptionProps={prescriptionProps} />
      </div>
    ),

    advice: () => (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <AdviceCard adviceProps={adviceProps} />
      </div>
    ),

    visitSummary: () => (
      <div className="border-b border-gray-200 dark:border-gray-700 pb-4 mb-6">
        <VisitSummary
          form={form}
          toothDiagnoses={form.toothDiagnoses}
          selectedTreatments={selectedTreatments}
          treatmentFees={treatmentFees}
          consultationFee={consultationFee}
          medicines={form.medicines}
        />
      </div>
    ),

    patientSummary: () => {
      const entries = form.toothDiagnoses || [];
      const total = entries.filter(e => e.diagnoses?.length > 0).length;
      const active = entries.filter(e => e.diagnoses?.length > 0 && !e.treatment && e.status !== 'treated' && e.severity !== 'severe').length;
      const planned = entries.filter(e => e.treatment && e.status !== 'treated').length;
      const completed = entries.filter(e => e.status === 'treated' || e.outcome === 'successful').length;
      const urgent = entries.filter(e => e.severity === 'severe').length;
      return patientProfile && total > 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4">
          <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Treatment Summary</h4>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2.5 text-center">
              <span className="text-xl font-bold text-amber-600 dark:text-amber-400">{active}</span>
              <p className="text-xs text-amber-500 dark:text-amber-400 mt-0.5">Active</p>
            </div>
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-2.5 text-center">
              <span className="text-xl font-bold text-blue-600 dark:text-blue-400">{planned}</span>
              <p className="text-xs text-blue-500 dark:text-blue-400 mt-0.5">Planned</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-2.5 text-center">
              <span className="text-xl font-bold text-green-600 dark:text-green-400">{completed}</span>
              <p className="text-xs text-green-500 dark:text-green-400 mt-0.5">Done</p>
            </div>
            <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2.5 text-center">
              <span className="text-xl font-bold text-red-600 dark:text-red-400">{urgent}</span>
              <p className="text-xs text-red-500 dark:text-red-400 mt-0.5">Urgent</p>
            </div>
          </div>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2 text-center">{total} teeth with diagnoses</p>
        </div>
      ) : null;
    },

    toothGridLegend: () => (
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
        <button
          type="button"
          onClick={() => setShowLegend(s => !s)}
          className="w-full px-4 py-2.5 flex items-center justify-between text-left cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-xl transition-colors"
        >
          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Chart Legend &amp; Tooth Indicators</span>
          <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">{showLegend ? 'Hide' : 'Show'}</span>
        </button>
        {showLegend && (
          <div className="px-4 pb-4 pt-2 border-t border-gray-100 dark:border-gray-800">
            <ToothGridLegend toothData={form.toothDiagnoses} />
          </div>
        )}
      </div>
    ),

    attachments: () => (
      <AttachmentsPanel
        mediaProps={mediaProps}
        currentMedia={currentAppointmentMedia}
        visitMediaGroups={previousVisitMediaGroups}
        getSignedUrl={getSignedUrl}
      />
    ),

    contextSidebar: (sectionFilter = 'all') => (
      <ContextSidebar
        sectionFilter={sectionFilter}
        appointmentId={appointmentId}
        patientProfile={patientProfile}
        patientVisits={patientVisits}
        medicalHistory={medicalHistory}
        form={form} setForm={setForm}
        submitting={submitting} visitMode={visitMode}
        errors={errors}
        selectedTreatments={selectedTreatments}
        treatmentFees={treatmentFees}
        totalFees={totalFees}
        consultationFee={consultationFee}
        medicines={form.medicines}
        medicineCharges={form.medicineCharges}
        onUpdateTreatmentFee={handleUpdateTreatmentFee}
        onUpdateConsultationFee={handleUpdateConsultationFee}
        onEditPatient={() => setShowEditDrawer(true)}
        onToggleTreatment={toggleTreatment}
        onAdjustQuantity={handleAdjustQuantity}
        getFee={getFee}
        // Payment props
        paymentStatus={paymentStatus} setPaymentStatus={setPaymentStatus}
        paidAmount={paidAmount} setPaidAmount={setPaidAmount}
        paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod}
        transactionId={transactionId} setTransactionId={setTransactionId}
        sendingPaymentLink={sendingPaymentLink} sendPaymentLink={sendPaymentLink}
        upiDeepLink={upiDeepLink} PAYMENT_METHODS={PAYMENT_METHODS} withPhonePrefix={withPhonePrefix}
        onMedicalHistorySave={async (payload) => {
          const patientId = patientProfile?.id || appointmentMeta?.patient_id;
          if (!patientId) { showToast('No patient selected', 'error'); return; }
          try {
            const res = await fetch(`/api/dashboard/patients/${patientId}/medical-history`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            if (res.ok) {
              const data = await res.json();
              setMedicalHistory(prev => ({ ...prev, ...payload }));
              showToast('Saved', 'success');
            } else {
              showToast('Failed to save', 'error');
            }
          } catch {
            showToast('Network error', 'error');
          }
        }}
      />
    ),
  };

  return (
    <div className="pb-24 lg:pb-10">
      <div>
        {/* ── Title Bar — patient context + persistent primary action ── */}
        <div className="pb-3 mb-4 flex flex-col gap-2.5 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {appointmentId && (
                <button onClick={() => router.push(returnTo === 'queue' ? '/dashboard/queue' : '/dashboard/appointments')} className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer shrink-0">
                  <ArrowLeft className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                </button>
              )}
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 tracking-tight truncate">
                  {visitMode === VISIT_MODES.EDIT_COMPLETED_VISIT
                    ? 'Edit Visit'
                    : appointmentId
                      ? 'Patient Visit'
                      : 'New Walk-in Visit'}
                </h1>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">Clinical record, dental chart &amp; prescription</p>
              </div>
            </div>
            {formDirty && (
              <span className="h-6 px-2 rounded-md text-[11px] font-medium bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700 inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Unsaved
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveDrawer(d => d === 'history' ? null : 'history')}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeDrawer === 'history'
                  ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white'
                  : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              <span>History &amp; Billing</span>
              {(medicalHistory?.allergies || medicalHistory?.chronicConditions) && (
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" title="Medical alert" />
              )}
              {totalFees > 0 && (
                <span className="text-[10px] opacity-75">· ₹{totalFees.toLocaleString('en-IN')}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer(d => d === 'followup' ? null : 'followup')}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeDrawer === 'followup'
                  ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white'
                  : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              Follow-up &amp; Files
            </button>
            <button type="button"
              onClick={() => setShowPreview(s => !s)}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showPreview
                  ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                  : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}>
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              {showPreview ? 'Hide Preview' : 'Preview'}
            </button>
            <button
              type="submit"
              form="visit-form"
              disabled={submitting}
              className="h-8 px-3 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center sm:ml-auto"
            >
              {submitting ? 'Saving...' : getVisitModeLabel(visitMode)}
            </button>
          </div>
        </div>

        {Object.keys(errors).length > 0 && (
          <div className="mt-3 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex items-start justify-between gap-3">
            <div className="text-xs text-red-700 dark:text-red-300 space-y-1">
              <p className="font-semibold">Please fix the following before saving:</p>
              <ul className="list-disc list-inside space-y-0.5">
                {Object.entries(errors).map(([field, msg]) => (
                  <li key={field}>{msg}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setErrors({})}
              className="text-red-500 hover:text-red-700 dark:hover:text-red-200 text-xs font-medium shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <form id="visit-form" onSubmit={handleSubmit}>
          {/* ── Draft restore banner ── */}
          {draftAvailable && (
            <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 rounded-2xl p-4 flex items-center justify-between shadow-sm mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                <p className="text-sm text-amber-800 dark:text-amber-300">You have an unsaved draft</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={restoreDraft}
                  className="px-3 py-1.5 text-xs font-medium bg-amber-100 dark:bg-amber-800 text-amber-800 dark:text-amber-200 rounded-lg hover:bg-amber-200 dark:hover:bg-amber-700 transition-all">Restore</button>
                <button type="button" onClick={dismissDraft}
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-all">Dismiss</button>
              </div>
            </div>
          )}

          {/* ── Draft restored indicator ── */}
          {draftRestored && (
            <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700 rounded-2xl p-3 flex items-center justify-between shadow-sm mb-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <p className="text-xs text-emerald-700 dark:text-emerald-300">Draft restored — changes auto-save every few seconds</p>
              </div>
              <button type="button" onClick={() => setDraftRestored(false)}
                className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-800/50 text-emerald-500 transition-all">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="space-y-5">
              <VoiceDictationBar
                onApply={(parsed) => {
                  setForm(f => {
                    let nextTeeth = [...f.toothDiagnoses];
                    for (const t of parsed.teeth) {
                      nextTeeth = [...nextTeeth.filter(x => x.tooth !== t.tooth), t];
                    }
                    const nextMeds = parsed.medicines.length > 0
                      ? [...f.medicines.filter(m => m.name), ...parsed.medicines]
                      : f.medicines;
                    const nextNotes = parsed.notes
                      ? (f.notes ? `${f.notes}\n${parsed.notes}` : parsed.notes)
                      : f.notes;
                    return {
                      ...f,
                      toothDiagnoses: nextTeeth,
                      medicines: nextMeds,
                      notes: nextNotes,
                    };
                  });
                  if (parsed.teeth.length > 0) {
                    setSelectedTooth(parsed.teeth[0].tooth);
                  }
                  showToast('Voice dictation applied to chart', 'success');
                }}
              />

              {/* ── Patient Context Card (Full-width compact header) ── */}
              {patientProfile && (
                <div className="border border-gray-200 dark:border-gray-800 rounded-xl bg-white dark:bg-gray-900 p-3 sm:p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    {/* Left: Avatar + Name + Clean Inline Demographics */}
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 shrink-0">
                        {(patientProfile.name || form.patientName || '?')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h2 className="text-sm sm:text-base font-semibold text-gray-900 dark:text-gray-100 truncate">
                            {patientProfile.name || form.patientName}
                          </h2>
                          {patientProfile.blood_group && (
                            <span className="px-1.5 py-0.5 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded text-[11px] font-semibold leading-none">
                              {patientProfile.blood_group}
                            </span>
                          )}
                          {medicalHistory?.allergies && (
                            <span className="px-2 py-0.5 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-md text-[11px] font-semibold leading-tight">
                              Allergy: {medicalHistory.allergies}
                            </span>
                          )}
                          {medicalHistory?.chronicConditions && (
                            <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-md text-[11px] font-medium leading-tight">
                              {medicalHistory.chronicConditions}
                            </span>
                          )}
                        </div>
                        {(() => {
                          const ageVal = form.patientAge || patientProfile.age;
                          const sexVal = form.patientSex || patientProfile.sex;
                          const phoneVal = patientProfile.phone || form.patientPhone;
                          const metaItems = [
                            ageVal ? `${ageVal} yrs` : null,
                            sexVal || null,
                            phoneVal || 'No phone',
                            patientProfile.location || null,
                            patientProfile.occupation || null,
                            patientProfile.address || null,
                            patientProfile.created_at ? `Since ${patientProfile.created_at.slice(0, 10)}` : null,
                          ].filter(Boolean);
                          return (
                            <div className="flex items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
                              {metaItems.map((item, idx) => (
                                <Fragment key={idx}>
                                  {idx > 0 && <span className="text-gray-300 dark:text-gray-700">·</span>}
                                  <span
                                    className={
                                      item === (phoneVal || 'No phone')
                                        ? 'font-mono'
                                        : item === patientProfile.address
                                          ? 'max-w-[200px] truncate'
                                          : ''
                                    }
                                    title={item === patientProfile.address ? patientProfile.address : undefined}
                                  >
                                    {item}
                                  </span>
                                </Fragment>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Right: Consistent Compact Action Toolbar */}
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button type="button" onClick={() => setShowEditDrawer(true)}
                        className="h-7 px-2.5 inline-flex items-center justify-center gap-1 text-[11px] font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer">
                        <Pencil className="w-3 h-3 shrink-0" />
                        <span>Edit Profile</span>
                      </button>
                      {!appointmentId && (
                        <>
                          <button type="button" onClick={() => setShowWalkInDrawer(true)}
                            className="h-7 px-2.5 inline-flex items-center justify-center gap-1 text-[11px] font-medium rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/30 transition-colors cursor-pointer">
                            <Plus className="w-3 h-3 shrink-0" />
                            <span>New Walk-in</span>
                          </button>
                          <button type="button" onClick={() => {
                            const nextOpen = !showPatientSearch;
                            setShowPatientSearch(nextOpen);
                            setForm(f => ({ ...f, patientName: nextOpen ? '' : (patientProfile?.name || '') }));
                          }}
                            className={`h-7 px-2.5 inline-flex items-center justify-center gap-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                              showPatientSearch
                                ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                                : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800'
                            }`}>
                            <Search className="w-3 h-3 shrink-0" />
                            <span>{showPatientSearch ? 'Cancel' : 'Change Patient'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {showPatientSearch && (
                    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 relative">
                      <div className="relative">
                        <input type="text" value={form.patientName}
                          onChange={e => setForm(f => ({ ...f, patientName: e.target.value }))}
                          placeholder="Search patient by name or phone..."
                          className="w-full h-9 pl-9 pr-3 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors placeholder-gray-400"
                          autoFocus />
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                      </div>
                      {searchResults.length > 0 && form.patientName.trim().length >= 2 && (
                        <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-50 max-h-[200px] overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
                          {searchResults.slice(0, 5).map((p) => (
                            <button key={p.id} type="button"
                              className="w-full text-left px-3.5 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center gap-3 cursor-pointer"
                              onClick={() => { setAppointmentId(null); setAppointmentMeta(null); selectPatient(p); setShowPatientSearch(false); }}>
                              <span className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs font-semibold text-gray-700 dark:text-gray-200 shrink-0">
                                {(p.name || '?')[0].toUpperCase()}
                              </span>
                              <span className="font-medium text-gray-900 dark:text-gray-100 truncate">{p.name}</span>
                              <span className="text-gray-400 shrink-0 text-xs font-mono ml-auto">{p.phone || ''}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ── Non-blocking 3-Step Clinical Flow ── */}
              {(() => {
                const chartedCount = (form.toothDiagnoses || []).filter(e => e.diagnoses?.length > 0 || e.treatment).length;
                const hasDiagnosisOrPlan = Boolean(form.diagnosis?.trim() || form.diagnosisSelected?.length > 0 || chartedCount > 0 || selectedTreatments?.length > 0);
                const rxCount = (form.medicines || []).length;
                const hasFinishContent = Boolean(rxCount > 0 || form.adviceSelected?.length > 0 || form.followUpDate);

                const enabledIds = new Set(leftSections.map(s => s.id));
                const step1RightIds = new Set(['findings', 'examination']);
                const step1RightSections = leftSections.filter(s => step1RightIds.has(s.id));

                const steps = [
                  { id: 1, label: 'Chart & Examine', badge: chartedCount > 0 ? `${chartedCount}` : null },
                  { id: 2, label: 'Diagnose & Plan', badge: hasDiagnosisOrPlan ? '✓' : null },
                  { id: 3, label: 'Prescribe & Finish', badge: rxCount > 0 ? `${rxCount}` : (hasFinishContent ? '✓' : null) },
                ];

                return (
                  <div className="space-y-4">
                    {/* Step Switcher Bar */}
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-1 grid grid-cols-3 gap-1">
                      {steps.map((step) => {
                        const isActive = activeStep === step.id;
                        return (
                          <button
                            key={step.id}
                            type="button"
                            onClick={() => setActiveStep(step.id)}
                            className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer min-w-0 ${
                              isActive
                                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-gray-200'
                            }`}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white dark:bg-gray-900/15 dark:text-gray-900'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                              }`}>
                                {step.id}
                              </span>
                              {step.badge && (
                                <span className={`sm:hidden px-1 py-0.5 rounded text-[9px] font-bold leading-none ${
                                  isActive
                                    ? 'bg-blue-500 text-white'
                                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300'
                                }`}>
                                  {step.badge}
                                </span>
                              )}
                            </div>
                            <span className="truncate max-w-full text-center leading-tight">{step.label}</span>
                            {step.badge && (
                              <span className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                                isActive
                                  ? 'bg-blue-500 text-white dark:bg-blue-600'
                                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300'
                              }`}>
                                {step.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Step 1: Chart & Examine */}
                    {activeStep === 1 && (
                      <div className="space-y-4">
                        {enabledIds.has('chiefComplaint') && SECTIONS.chiefComplaint?.()}
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                          <div className="xl:col-span-7 space-y-4">
                            {enabledIds.has('toothChart') && SECTIONS.toothChart?.()}
                          </div>
                          <div className="xl:col-span-5 space-y-4">
                            {step1RightSections.map(section => (
                              <Fragment key={section.id}>
                                {SECTIONS[section.id]?.()}
                              </Fragment>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Step 2: Diagnose & Plan */}
                    {activeStep === 2 && (
                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                        <div className="xl:col-span-6 space-y-4">
                          {enabledIds.has('overallDiagnosis') && SECTIONS.overallDiagnosis?.()}
                        </div>
                        <div className="xl:col-span-6 space-y-4">
                          {enabledIds.has('treatmentPlan') && SECTIONS.treatmentPlan?.()}
                        </div>
                      </div>
                    )}

                    {/* Step 3: Prescribe & Finish */}
                    {activeStep === 3 && (
                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                        <div className="xl:col-span-7 space-y-4">
                          {enabledIds.has('prescription') && SECTIONS.prescription?.()}
                        </div>
                        <div className="xl:col-span-5 space-y-4">
                          {enabledIds.has('advice') && SECTIONS.advice?.()}
                          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Follow-up
                              </span>
                              <button
                                type="button"
                                onClick={() => { setHistoryModalTab('billing'); setActiveDrawer('history'); }}
                                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                Billing{totalFees > 0 ? ` (₹${totalFees.toLocaleString('en-IN')})` : ''} →
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="date"
                                value={form.followUpDate}
                                onChange={e => setForm(f => ({ ...f, followUpDate: e.target.value }))}
                                className="px-2.5 py-2 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                              />
                              <input
                                type="text"
                                value={form.followUpInstructions}
                                onChange={e => setForm(f => ({ ...f, followUpInstructions: e.target.value }))}
                                placeholder="Follow-up instructions..."
                                className="sm:col-span-2 px-2.5 py-2 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder-gray-400"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Step Footer Navigation */}
                    <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-800">
                      <div>
                        {activeStep > 1 && (
                          <button
                            type="button"
                            onClick={() => setActiveStep(s => Math.max(1, s - 1))}
                            className="h-9 px-3.5 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                          >
                            ← Back
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {activeStep < 3 ? (
                          <button
                            type="button"
                            onClick={() => setActiveStep(s => Math.min(3, s + 1))}
                            className="h-9 px-4 text-xs font-semibold rounded-lg bg-gray-900 hover:bg-gray-800 dark:bg-white dark:hover:bg-gray-100 text-white dark:text-gray-900 transition-colors cursor-pointer"
                          >
                            Next: {activeStep === 1 ? 'Diagnose & Plan' : 'Prescribe & Finish'} →
                          </button>
                        ) : (
                          <button
                            type="submit"
                            form="visit-form"
                            disabled={submitting}
                            className="h-9 px-4 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            {submitting ? 'Saving...' : getVisitModeLabel(visitMode)}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
          </div>
        </form>

        {/* Centered Modal: History & Billing (separate from Follow-up & Files) */}
        {activeDrawer === 'history' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setActiveDrawer(null)} />
            <div
              className="relative w-full max-w-2xl max-h-[90dvh] bg-gray-50 dark:bg-gray-950 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="px-5 pt-4 pb-3 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shrink-0 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">History &amp; Billing</h3>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer(null)}
                    className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-gray-100 dark:bg-gray-800/80">
                  <button
                    type="button"
                    onClick={() => setHistoryModalTab('history')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      historyModalTab === 'history'
                        ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <span>History &amp; Medical</span>
                    {(medicalHistory?.allergies || medicalHistory?.chronicConditions) && (
                      <span className="w-2 h-2 rounded-full bg-red-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryModalTab('billing')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      historyModalTab === 'billing'
                        ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <span>Billing</span>
                    {totalFees > 0 && (
                      <span className="text-[10px] opacity-75">· ₹{totalFees.toLocaleString('en-IN')}</span>
                    )}
                  </button>
                </div>
              </div>
              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                {SECTIONS.contextSidebar?.(historyModalTab)}
              </div>
              <div className="px-5 py-3 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveDrawer(null)}
                  className="h-8 px-4 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Centered Modal: Follow-up & Files (separate from History & Billing) */}
        {activeDrawer === 'followup' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setActiveDrawer(null)} />
            <div
              className="relative w-full max-w-2xl max-h-[90dvh] bg-gray-50 dark:bg-gray-950 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="px-5 pt-4 pb-3 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shrink-0 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Follow-up &amp; Files</h3>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer(null)}
                    className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-gray-100 dark:bg-gray-800/80">
                  <button
                    type="button"
                    onClick={() => setFollowupModalTab('followup')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      followupModalTab === 'followup'
                        ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <span>Follow-up</span>
                    {form.followUpDate && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold leading-none">
                        ✓
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFollowupModalTab('files')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      followupModalTab === 'files'
                        ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <span>Files &amp; Attachments</span>
                    {mediaFiles.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[10px] font-bold leading-none">
                        {mediaFiles.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                {followupModalTab === 'followup' ? (
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 space-y-3">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Next Follow-up
                    </span>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Follow-up Date</label>
                        <input
                          type="date"
                          value={form.followUpDate}
                          onChange={e => setForm(f => ({ ...f, followUpDate: e.target.value }))}
                          className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Instructions</label>
                        <textarea
                          rows={3}
                          value={form.followUpInstructions}
                          onChange={e => setForm(f => ({ ...f, followUpInstructions: e.target.value }))}
                          placeholder="Follow-up instructions..."
                          className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder-gray-400 resize-none"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  SECTIONS.attachments?.()
                )}
              </div>
              <div className="px-5 py-3 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveDrawer(null)}
                  className="h-8 px-4 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Sticky Bottom Bar — always available, including walk-ins */}
        <div className="fixed bottom-0 left-0 right-0 lg:hidden bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200/80 dark:border-gray-800/80 px-4 py-3 flex items-center justify-between z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-safe-bottom">
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider truncate max-w-[150px]">
              {patientProfile?.name || form.patientName || 'New patient'}
            </span>
            <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{totalFees.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview(s => !s)}
              className={`p-2.5 rounded-xl border transition-all active:scale-95 flex items-center justify-center ${
                showPreview
                  ? 'bg-blue-500 border-blue-500 text-white shadow-sm'
                  : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:text-blue-500 hover:border-blue-200'
              }`}
              title="Preview Prescription"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
            <button
              type="submit"
              form="visit-form"
              disabled={submitting}
              className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-gray-900 text-white hover:bg-gray-800 disabled:bg-gray-400 disabled:cursor-not-allowed dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100 transition-colors active:scale-[0.98]"
            >
              {submitting ? 'Saving...' : getVisitModeLabel(visitMode)}
            </button>
          </div>
        </div>

        {Object.keys(errors).length > 0 && (
          <div className="mt-3 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex items-start justify-between gap-3">
            <div className="text-xs text-red-700 dark:text-red-300 space-y-1">
              <p className="font-semibold">Please fix the following before saving:</p>
              <ul className="list-disc list-inside space-y-0.5">
                {Object.entries(errors).map(([field, msg]) => (
                  <li key={field}>{msg}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setErrors({})}
              className="text-red-500 hover:text-red-700 dark:hover:text-red-200 text-xs font-medium shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ── Overlays ── */}
        {showPreview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setShowPreview(false)} />
            <div
              className="relative w-full max-w-[796px] max-h-[90dvh] rounded-2xl shadow-2xl overflow-hidden bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <PrescriptionPreview
                form={form}
                patientProfile={patientProfile}
                treatmentFees={treatmentFees}
                consultationFee={consultationFee}
                onClose={() => setShowPreview(false)}
              />
            </div>
          </div>
        )}
        {showCamera && (
          <CameraViewfinder
            onCapture={handleCameraCapture}
            onClose={() => setShowCamera(false)}
          />
        )}
        {showWalkInDrawer && (
          <WalkInDrawer
            initialName={walkInPrefill.name}
            initialPhone={walkInPrefill.phone}
            onComplete={(p) => { setWalkInPrefill({ name: '', phone: '' }); return handleWalkInComplete(p); }}
            onClose={() => { setShowWalkInDrawer(false); setWalkInPrefill({ name: '', phone: '' }); }}
          />
        )}
        {showEditDrawer && (
          <EditPatientDrawer patientProfile={patientProfile} onClose={() => setShowEditDrawer(false)} showToast={showToast} onSaved={(updated) => {
            const p = updated?.patient || updated;
            if (p?.id) {
              setPatientProfile(p);
              setForm(f => ({
                ...f,
                patientName: p.name || '',
                patientPhone: stripPhonePrefix(p.phone || ''),
                patientAge: p.age?.toString() || '',
                patientSex: normalizeSex(p.sex),
                patientLocation: p.location || '',
              }));
              return;
            }
            setPatientProfile(p);
            setForm(f => ({
              ...f,
              patientName: p?.name || '',
              patientPhone: stripPhonePrefix(p?.phone || ''),
              patientAge: p?.age?.toString() || '',
              patientSex: normalizeSex(p?.sex),
              patientLocation: p?.location || '',
            }));
          }} />
        )}

        {/* ── Per-Tooth Centered Modal ── */}
        {selectedTooth && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer" onClick={handleToothClose} />
            <div
              className="relative w-full max-w-xl max-h-[90dvh] bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <PerToothDiagnosisPanel
                key={selectedTooth}
                toothNumber={selectedTooth}
                currentEntry={selectedToothEntry}
                diagnosisOptions={diagnosisOptions}
                treatmentsFavorites={treatmentFavorites}
                customTreatments={customTreatments}
                history={selectedToothHistory}
                onSave={handleToothSave}
                onClose={handleToothClose}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
