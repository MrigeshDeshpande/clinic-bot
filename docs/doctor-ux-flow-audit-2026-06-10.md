# Doctor UX / Flow Audit (2026-06-10)

Scope (static code inspection, no runtime click-through): `src/app/dashboard/layout.js` (nav), `dashboard/page.js` (overview), `dashboard/appointments/page.js`, `dashboard/queue/page.js`, `dashboard/visit/page.js`, `dashboard/patients/[id]/page.js`, `dashboard/patients/page.js`, `dashboard/schedule/page.js`, `dashboard/due-reminders/page.js`, `dashboard/extractions/page.js`, and key modals/components (`AppointmentDetailsModal`, `QuickCheckoutModal`, `WeekView/DayTimeline/SlotGrid` usage, `visit/ContextSidebar`, `visit/VisitSummary`).

## High-impact flow breaks (doctor perspective)

1. **No single “doctor start” path; same appointment opens different destinations depending on where you click.**
   - Slot grid (overview, `dashboard/page.js` ~slot buttons) routes a booked slot to the patient profile: `router.push(/dashboard/patients/${bookedAppt.patient_id})`.
   - Week/Day calendar clicks open `AppointmentDetailsModal` (routing hub) instead.
   - Queue “Start Visit” goes to clinical visit: `/dashboard/visit?appointmentId=...&mode=completeAppointment&returnTo=queue` (`dashboard/queue/page.js`).
   - Appointment Details modal “Edit Visit” also goes to `/dashboard/visit?appointmentId=...&mode=completeAppointment` (`components/AppointmentDetailsModal.js`), but the label says *Edit Visit* while the mode is *complete appointment*.
   - Appointments list mixes `Edit` / `₹ Quick Checkout` / status actions (`dashboard/appointments/page.js`).
   Net effect: a doctor has to remember which surface means “review chart”, which means “start clinical visit”, and which means “collect payment”.

2. **The calendar click modal is a receptionist routing hub, not a clinical handoff.**
   - `AppointmentDetailsModal` shows only name/time/treatment/status/arrival and offers `Edit Visit`, primary `Quick Checkout`, `Cancel Appointment` (`components/AppointmentDetailsModal.js`).
   - Missing doctor-needed context at the decision point: reason/chief complaint, alerts (allergy/medical), last visit/treatment plan status, balance, or a direct “Open Patient Chart” action. A doctor clicking an appointment can’t answer “who is this and what am I walking into?” without taking another hop.

3. **Overview (home) is optimized for booking/reception, not “next patient / clinical readiness.”**
   - `dashboard/page.js` defaults to day view and centers a booking/slot surface (`SlotGrid` + `QuickBookForm`) plus KPI cards (appointments/waiting/in session/completed/revenue). 
   - `AttentionPanel` is present (useful), but the primary visual/task surface is slot booking. “Quick Checkout” / “Rapid Walk-In” are surfaced as first-class dashboard actions; there is no equivalent “Start next visit” / “Today’s clinical queue” doctor-first CTA on the home surface.

4. **Clinical visit page mixes charting, billing, and admin actions in one form.**
   - `visit/page.js` default layout (`DEFAULT_VISIT_LAYOUT`): left = chief complaint, medical history, tooth chart, findings, overall diagnosis, treatment plan, examination, prescription, advice, visit summary; right = patient summary, tooth grid legend, attachments, context sidebar.
   - `ContextSidebar` (`components/visit/ContextSidebar.js`) contains `MedicalHistoryPanel` (editable), *Patient Alerts*, *Recent Visits*, and a full **Bill** block (treatment selection, manual charges, payment status/method/transaction/UPI link). Billing/collection controls sit beside clinical charting.
   - Medical history is duplicated in 3 places: top patient context card (allergies/blood group/BP/weight snippet), left “Medical History” read-only summary section, and right sidebar editable “Medical History” panel.
   - The patient context card exposes `Edit Profile`, `New Walk-in`, and `Change Patient` during an active visit (`visit/page.js`, patient card) — “New Walk-in / Change Patient” are high-risk/destructive-feeling actions mid-charting.

5. **Visit entry/identity is ambiguous (“Log Visit” means many things).**
   - Nav label is `Log Visit` (`layout.js`) and the page title is always `Log Visit` (`visit/page.js`) even for appointment completion/edit-completed flows; only the submit button changes via `getVisitModeLabel(visitMode)`.
   - Opening `/dashboard/visit` directly (nav) drops into a blank patient-search / “Register Walk-in” flow (reception/walk-in entry), not a doctor’s “pick today’s patient and chart” flow.
   - Patient profile “Log Visit” links to `/dashboard/visit?name=...&phone=...` (prefill only, no appointment/mode context), which creates a disconnected visit rather than a contextual clinical encounter.

6. **Post-save screen pushes a non-clinical “rate the patient” task.**
   - After save (`visit/page.js` result screen) the doctor sees “Patient Review” with star categories (`RATING_CATEGORIES`) + notes + “Save Review”, plus “Print / Log Another Visit / Back…”. This interrupts clinical closure with an awkward patient-rating workflow and receptionist wording (“Log Another Visit”).

## Persona / IA mismatches

7. **Doctor and receptionist workbenches are interleaved, not separated by intent.**
   - MAIN nav mixes `Overview`, `Appointments`, `Patients`, `Statistics`, `Log Visit` (`layout.js`). “Queue Board” exists separately under OPERATIONS, but queue/appointments/overview all partially duplicate arrival/completion controls.
   - “Statistics/Revenue” and “Due Reminders” are billing/admin surfaces; “Quick Checkout” is prominent in appointment/calendar flows. Useful for reception, but they crowd the doctor’s primary path (next patient -> chart -> plan -> Rx -> follow-up).

8. **“Schedule” is misnamed for a doctor’s mental model.**
   - `/dashboard/schedule` (`dashboard/schedule/page.js`) is clinic closure/block-date management (“Block this date / blocked dates”). A doctor looking for “my schedule” expects the day’s appointments; that actually lives across Overview/Queue/Appointments.

9. **“Extractions” nav name is dangerously ambiguous in a dental app.**
   - `/dashboard/extractions` (`dashboard/extractions/page.js`) is an AI “Prescription Extractions” review queue (OCR extraction statuses: extraction completed/review pending/approved/rejected). For a dentist, “Extractions” means tooth extractions. This is a terminology collision that will misroute users.

## Clinical documentation friction (inside the visit)

10. **Diagnosis/treatment is split across multiple competing inputs.**
    - Per-tooth diagnosis is captured in the tooth chart/panel (`toothDiagnoses`), but the form also carries overall `diagnosisSelected`/`diagnosis` fields, separate “Overall Diagnosis” and “Treatment Plan” sections, and “Findings” renders intra-oral findings plus a visit-notes card (`SECTIONS.findings` in `visit/page.js`). A doctor can record the “real” diagnosis in per-tooth chart and still leave overall diagnosis/treatment/notes inconsistent — with no clear “source of truth”.

11. **“Visit Summary” is duplicated / low-signal.**
    - Left column includes a collapsible `Visit Summary` section (`components/visit/VisitSummary.js`) while the right sidebar already exposes recent visits/bill/current-visit context (`ContextSidebar`). Summary is also hidden behind a collapsed toggle, so it doesn’t function as a reliable “review before save”.

12. **Doctor review/feedback surfaces are conceptually off.**
    - Patient profile has a “Doctor’s Review” star-rating block for the patient (`dashboard/patients/[id]/page.js`, `patientRatings` / “Save Review”) and the visit result screen repeats a patient-rating prompt. This reads as rating the patient (not documenting clinical outcome), which is an awkward/unclear clinician workflow.

## What’s already aligned (worth preserving)

- Separation of *clinical visit* vs *Quick Checkout* completion path is good (matches the stated architecture: same completion endpoint, different UIs).
- Queue’s `Start Visit` deep-link carries `appointmentId + mode=completeAppointment + returnTo=queue` — this is the closest to a correct doctor handoff.
- Attention panel on dashboard is a good doctor-facing signal; it’s just not the primary workflow entry.

## Status

- [x] Item 1 (started): unify appointment click behavior + make appointment modal doctor-oriented.
- [ ] Items 2-12: pending.

## Progress update (implemented)

### Item 1 — done (earlier)
- Dashboard `SlotGrid` booked-slot clicks now open the appointment modal (same handoff as Week/Day) instead of routing directly to patient profile.
- `AppointmentDetailsModal` now prioritizes doctor flow: **Start Visit** is primary for confirmed appointments, **Open Patient Chart** added, **Quick Checkout** demoted to secondary. Completed appointments get **Open Visit Record** + **Open Patient Chart**.

### Item 2 — done
- `AppointmentDetailsModal` now loads patient context on open (`/api/dashboard/patients/:id`) and shows clinical handoff info: allergy/condition/med alerts, last visit summary (date/treatment/complaint or diagnosis), and outstanding balance.

### Item 3 — partially done
- Dashboard now shows a doctor-first **Next patient** card (prioritizes in-session, then arrived, then scheduled) with **Start Visit** and **Chart** actions.
- Reception/booking surfaces remain (by design for shared workstation), but the doctor now has a primary clinical CTA above the calendar.

### Item 4 — partially done
- Visit page: hid risky mid-visit actions (**New Walk-in**, **Change Patient**) when the visit is linked to an appointment (`appointmentId` present). **Edit Profile** remains.
- Visit page: disabled duplicate left-column `Medical / Dental History` section by default (sidebar medical history panel + top patient card alerts remain).
- Not yet done: split/restructure the right-side billing block from clinical charting (ContextSidebar still mixes Bill + clinical context) and reduce diagnosis/treatment duplication across sections.

### Item 5 — done
- Nav label changed from `Log Visit` to `New Visit` (`src/app/dashboard/layout.js`).
- Visit page title is now mode-aware: **Edit Visit** / **Patient Visit** / **New Walk-in Visit**.
- Result screen CTA changed from `Log Another Visit` to `New Walk-in Visit`.
- Patient profile already used `New Visit` + `patientId` + `CREATE_WALK_IN` mode (kept; no regression).

### Files changed in this pass
- `docs/doctor-ux-flow-audit-2026-06-10.md`
- `src/app/dashboard/page.js`
- `src/components/AppointmentDetailsModal.js`
- `src/app/dashboard/visit/page.js`
- `src/app/dashboard/layout.js`

### Remaining (from audit)
- Item 4 remainder: separate billing/checkout from doctor charting; consolidate diagnosis/treatment "source of truth".
- Item 6: post-save patient-rating interruption / wording cleanup.
- Item 7: clearer doctor vs reception IA separation (queue/appointments/overview overlap).
- Item 8: rename/clarify "Schedule" (currently clinic closure management).
- Item 9: rename "Extractions" (AI prescription extraction review) to avoid dental-term collision.
- Items 10-12: diagnosis duplication, visit summary duplication/placement, doctor-review concept.

## Re-baseline (after Phases A/B/C + restored items 1-5)

Branch `feat/ui-ux-doctor-first-clinical-loop` was synced with `main` (layout-nav bug fixes) and the stashed items 1-5 were restored. The earlier audit above is historical; this section is the current source of truth.

Already addressed (do not redo):
- Items 1-3: unified appointment click flow + clinical handoff modal; doctor-first dashboard header/day view/next-patient card; attention fetch decoupled from overview.
- Item 5: `New Visit` nav label + mode-aware visit title (`Edit Visit` / `Patient Visit` / `New Walk-in Visit`).
- Phase A: visible clinical notes editor, provisional diagnosis chips, single per-tooth editor, one save surface, session-scoped drafts.
- Phase C: clinical label normalization on patient profile, tooth-drawer keyboard/scroll handling, load-error message + retry.

Still open (in proposed execution order):
1. **Item 4 remainder (next slice):** `ContextSidebar` still mixes the projected bill/payment block with clinical context (alerts, recent visits, medical history, follow-up). Extract billing/payment into `src/components/visit/BillingPanel.js` and collapse it by default for appointment-linked visits; keep clinical context first. No schema/API changes.
2. **Items 10-12:** per-tooth chart is the de-facto clinical source of truth, but “Overall Diagnosis” and “Treatment Plan” remain independent free-text inputs; visit summary is duplicated/collapsed. Plan: derive a read-only summary from per-tooth data with an explicit override input; keep existing fields for backward compatibility.
3. **Item 6:** post-save “Patient Review” star block still interrupts clinical closure in `src/app/dashboard/visit/page.js` (~lines 1737-1787). Remove from result screen; keep on patient profile only (or drop entirely).
4. **Items 8/9/7 (low-risk IA):** nav labels `Schedule` (actually clinic closure management) and `Extractions` (actually AI prescription-extraction review) are still ambiguous; group nav into Clinical / Operations / System.

Verification after each slice: ESLint on touched files, full `vitest run`, `next build`, then a doctor-path smoke check (queue → start visit → chart → save).
