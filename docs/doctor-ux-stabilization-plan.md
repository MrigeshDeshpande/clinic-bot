# Doctor UX Stabilization & Declutter Plan

**Branch:** `feat/doctor-ux-stabilization` (branched from `feat/ui-ux-doctor-first-clinical-loop`; do not push to `main`).

## Goal
Make the doctor's daily clinical loop calm, predictable, and bug-free by:
1. Fixing live UX-breaking bugs (crashes, 405s, silent failures, data loss).
2. Reducing visual noise through progressive disclosure (one primary workflow, secondary panels collapsed by default).

---

## Phase 1: Fix Live UX-Breaking Bugs
- [ ] **Appointment Cancel 405** (`src/components/AppointmentDetailsModal.js`):
  - Change `PATCH /api/dashboard/appointments` to `PATCH /api/dashboard/appointments/${appointment.id}` and trigger parent refresh on success.
- [ ] **Patient Profile Crash** (`src/app/dashboard/patients/[id]/page.js`):
  - Fix `endChat()` calling undeclared `setManualModeStartedAt(null)`.
- [ ] **Visit Cockpit Data Loss** (`src/app/dashboard/visit/page.js`):
  - Prevent `restoreDraft()` from overwriting restored draft clinical fields with `lastVisit`.
  - Fix `applyPatientProfile` / `selectPatient` reading `chronicConditions`/`bloodGroup` instead of `chronic_conditions`/`blood_group`.
- [ ] **Attention Panel** (`src/components/AttentionPanel.js`, `src/app/api/dashboard/attention/[id]/route.js`):
  - Fix `item.followup_date` → `item.follow_up_date` so overdue dates/badges render.
  - Fix `await params` in `PATCH /api/dashboard/attention/[id]/route.js`.
  - Surface errors via toast instead of silent `catch {}`.
- [ ] **Visit Completion & PDFs** (`src/services/completeVisit.js`, `src/services/createWalkIn.js`, `src/lib/prescription.js`, `src/lib/compileDocument.js`):
  - Guard `patient_id = null` before timeline calls so visits without a linked patient don't roll back.
  - Fix `completeVisit.js` CTE `updateResult.count === 0` check.
  - Ensure `prescription.js` / `compileDocument.js` render `treatmentCharges` when `treatmentFees` is absent.

## Phase 2: UI/UX Declutter (Doctor-First)
- [ ] **Visit Cockpit** (`src/app/dashboard/visit/page.js`, `src/components/visit/ContextSidebar.js`, `src/components/visit/BillingPanel.js`):
  - Finish extracting billing into collapsible `BillingPanel` (collapsed by default).
  - Keep primary flow focused: Patient Header + Alerts (only when present), Diagnosis/Tooth Chart, Prescription/Advice, and primary `Complete Visit` CTA.
- [ ] **Tooth Chart** (`src/components/ToothGrid.js`, `src/components/PerToothDiagnosisPanel.js`):
  - Fix overlapping `22x22` surface hit zones in `PerToothDiagnosisPanel` (`40x40` viewBox).
  - Fix `ToothButton` `React.memo` comparator to include `entry?.outcome`.
- [ ] **Dashboard & Styling Cleanup** (`src/app/dashboard/page.js`, `src/components/WeekView.js`, `src/components/DayTimeline.js`, `src/app/dashboard/appointments/page.js`, `src/app/dashboard/due-reminders/page.js`):
  - Fix invalid Tailwind shade typos (`bg-gray-805`, `text-teal-650`, `bg-gray-150/70`, etc.) and dynamic `bg-${s.color}-50` classes.
  - Remove dead `VisitCompleteModal.js` if unused.

## Verification
- Run `npm test`, `npm run lint`, and `npm run build` after each phase.
