# Hospital workflow review

This review distinguishes the behavior present before the workflow changes from the additions made to connect it. The application has eight operational dashboards; `/architecture` is an informational page, not a ninth dashboard.

## Existing features

| Dashboard | Role | Existing workflow and data |
| --- | --- | --- |
| Admin (`/dashboard/admin`) | `ADMIN` | Hospital KPIs, departments, staff status, and audit history. Uses users, departments, and audit-log APIs. |
| Doctor (`/dashboard/doctor`) | `DOCTOR` | Appointment queue, consultations, prescriptions, and lab orders. Uses doctor, appointment, consultation, prescription, and lab-order records. |
| Reception (`/dashboard/reception`) | `RECEPTIONIST` | Patient registration, appointment scheduling/check-in, and queue. Stores patient and appointment records. |
| Nurse (`/dashboard/nurse`) | `NURSE` (also Admin/Doctor access) | Ward beds, admissions/discharges, and vital records. Uses patient, bed, and vital-record data. |
| Lab (`/dashboard/lab`) | `LAB_TECH` | Lab worklist, sample lifecycle, results, and critical flags. Uses lab-order records. |
| Pharmacy (`/dashboard/pharmacy`) | `PHARMACIST` | Prescription fulfillment, medicine stock, expiry and reorder alerts. Dispensing decrements inventory. |
| Billing (`/dashboard/billing`) | `BILLING` (also Admin/Reception access for operational billing) | Invoices, payments, claims, settings, and financial analytics. Uses invoice, payment, claim, and billing-settings records. |
| Patient (`/dashboard/patient`) | `PATIENT` | Patient-specific appointments, records, lab results, prescriptions, invoices, and profile information. Records are linked to the authenticated patient. |

Sign-in supports email/password accounts and the existing demo-role launcher. The API uses JWT authentication, role checks, MongoDB/Mongoose models, and audit records for selected changes. The UI is routed in `apps/web/src/App.tsx`; backend endpoints are grouped under `apps/api/src/routes`; schemas are in `apps/api/src/models`.

Before the additions below, the patient portal's queue/health/telemedicine/notifications/support/privacy destinations and Billing claims/analytics/notifications destinations included placeholder content. Billing's data model and backend already supported invoices, payment handling, claims, and settings. The clinical, lab, pharmacy, ward, and reception operations already existed but did not consistently hand off billable events or enforce ownership and role restrictions.

## Workflow gaps

- Staff-created front-desk patients are not automatically linked to a login account. Self-registration now creates linked patient and user records; account-linking for an existing patient remains a separate administrative task.
- Telemedicine is an appointment type only. There is no video-call provider, call session, or online-consultation connection.
- Online payment is simulated; no payment gateway or settlement integration is configured.
- The application has operational/financial dashboards, but no scheduled report delivery or report-export workflow was established by this change.
- Support requests are persisted and Admins can update their status, but there is no support SLA, assignment queue, or patient notification on resolution.
- Automatically generated service invoices are unpaid invoices for Billing to process; there is no automatic card/bank charge.

## Proposed new features

The following workflow additions were implemented using the existing React, Express, Zod, JWT, and Mongoose patterns.

| Feature | Dashboard and role | Connection to existing workflow | Data and permissions |
| --- | --- | --- | --- |
| Patient self-registration | Public registration page, then Patient portal (`PATIENT`) | Creates a login and linked patient record, then starts the patient at their own portal. | Validated account/contact/demographic fields; transactionally creates `User` and `Patient`; email uniqueness and patient-role assignment are enforced. |
| Role and account enforcement | All operational dashboards and API routes | Prevents a hidden UI route or stale login from bypassing the corresponding API workflow. | API handlers check roles; patient-facing reads are scoped to the linked patient; authentication rechecks that the account is active and refreshes role/name/email from the database. |
| Appointment scheduling handoff | Reception and Patient (`RECEPTIONIST`, `PATIENT`); clinicians receive the queue (`DOCTOR`) | Books an appointment into the existing queue and supports cancellation/status transitions; telemedicine can be selected as an appointment type. | Valid future date/time, doctor/department and patient IDs, collision checks, and role/ownership checks. Telemedicine does not start a video call. |
| Service-to-invoice handoff | Billing (`BILLING`; Admin oversight), triggered by Doctor, Lab, Pharmacy, and Nurse workflows | Creates an unpaid invoice after a consultation, completed lab order, prescription dispensing, or bed stay, so Billing can record payment through its existing flow. | Existing consultation/lab/prescription/bed and rate data, patient/department, billing tax/due-day settings, and a unique source reference to avoid duplicate service invoices. |
| Patient portal modules | Patient (`PATIENT`) | Makes appointments, queue information, records, labs, prescriptions, billing, health/profile, notifications, and privacy/security destinations usable with existing records and portal APIs. | Patient-owned records only; password changes require the current password; profile fields are validated and synchronized with the linked login account. |
| Patient support requests | Patient submits (`PATIENT`); Admin resolves (`ADMIN`) | Adds a support handoff from the patient portal to an Admin worklist. | Validated category/subject/message; patient ID comes from the authenticated account, never the request body; Admin-only listing and status changes are audited. |
| Billing and lab completion handoffs | Billing (`BILLING`) and Lab (`LAB_TECH`) | Exposes existing claims/analytics/notifications panels and makes lab sample progression follow the backend state sequence with visible action feedback. | Existing invoices/claims/lab orders; APIs validate allowed roles and transitions. |

## Review the workflows

1. Start the API and web app with `npm run dev`, then open `http://localhost:5173`.
2. Use the login page's demo-role launcher to inspect each dashboard. Use `/register` to exercise patient self-registration; registration requires a reachable MongoDB replica set because it writes the linked records transactionally.
3. In Reception, register a patient and schedule a future appointment. In Doctor, move the appointment through the queue, save a consultation, and add prescriptions/lab orders.
4. In Lab, advance an order through collection, processing, and completion. In Pharmacy, dispense a prescription and check inventory.
5. In Nurse, admit a patient to an available bed and discharge the patient. In Billing, inspect generated invoices and record payments.
6. In Patient, inspect only the linked patient's records, book/cancel an appointment, update profile/security information, and submit a support request. In Admin, update the support request and inspect the audit trail.
7. Attempt the same protected API with a different role to confirm the backend returns `403`; patient API reads should not return another patient's records.

The UI intentionally labels telemedicine as not configured for video and online payment as simulated. These require external services and credentials that are not part of this repository.
