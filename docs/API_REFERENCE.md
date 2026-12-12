# API Reference

Base URL: `http://localhost:5000/api/v1`

The API is JSON-based. Protected routes require `Authorization: Bearer <JWT>`. Authentication and role checks are implemented in `apps/api/src/middleware/auth.ts`; request-body validation uses Zod schemas in the route modules.

## Health

| Method | Path | Description | Authentication |
|---|---|---|---|
| GET | `/health` | Service, uptime and database readiness | No |

## Authentication

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/auth/login` | Authenticate with credentials |
| POST | `/api/v1/auth/demo-login` | Create a demo session |
| POST | `/api/v1/auth/register-patient` | Register a patient account |
| GET | `/api/v1/auth/me` | Get the current authenticated user |
| PUT | `/api/v1/auth/password` | Change the current user's password |
| POST | `/api/v1/auth/logout` | Record logout |

## Dashboard

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/dashboard/overview` | Get role-aware dashboard overview |

## Patients

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/patients/support-requests` | List patient support requests |
| POST | `/api/v1/patients/support-requests` | Create a support request |
| PATCH | `/api/v1/patients/my-profile` | Update the current patient profile |
| GET | `/api/v1/patients/` | List patients |
| POST | `/api/v1/patients/` | Create a patient |
| GET | `/api/v1/patients/my-portal` | Get patient portal data |
| GET | `/api/v1/patients/{id}` | Get a patient by ID |
| PATCH | `/api/v1/patients/{id}/care-status` | Update patient care status |
| GET | `/api/v1/patients/my-records` | Get current patient's records |

## Appointments

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/appointments/` | List appointments |
| POST | `/api/v1/appointments/` | Create an appointment |
| PATCH | `/api/v1/appointments/{id}/status` | Update appointment status |
| GET | `/api/v1/appointments/my-queue` | Get current user's queue |
| PATCH | `/api/v1/appointments/{id}/reschedule` | Reschedule appointment |
| POST | `/api/v1/appointments/{id}/check-in` | Check in an appointment |
| POST | `/api/v1/appointments/{id}/cancel` | Cancel appointment |

## Clinical

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/clinical/consultations` | List consultations |
| POST | `/api/v1/clinical/consultations` | Create a consultation |

## Wards

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/wards/beds` | List ward beds |
| POST | `/api/v1/wards/beds/{id}/admit` | Admit a patient to a bed |
| POST | `/api/v1/wards/beds/{id}/discharge` | Discharge a patient |
| GET | `/api/v1/wards/vitals` | List patient vital records |
| POST | `/api/v1/wards/vitals` | Record patient vitals |

## Lab

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/lab/orders` | List lab orders |
| POST | `/api/v1/lab/orders` | Create a lab order |
| PATCH | `/api/v1/lab/orders/{id}` | Update lab order status/results |
| GET | `/api/v1/lab/orders/{id}/pdf` | Download a lab report PDF |

## Pharmacy

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/pharmacy/medicines` | List medicines |
| POST | `/api/v1/pharmacy/medicines` | Create a medicine |
| PATCH | `/api/v1/pharmacy/medicines/{id}/restock` | Restock a medicine |
| GET | `/api/v1/pharmacy/prescriptions` | List prescriptions |
| POST | `/api/v1/pharmacy/prescriptions/{id}/dispense` | Dispense a prescription |
| GET | `/api/v1/pharmacy/prescriptions/{id}/pdf` | Download a prescription PDF |
| POST | `/api/v1/pharmacy/prescriptions/{id}/refill` | Request a prescription refill |

## Billing

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/billing/providers` | List insurance providers |
| POST | `/api/v1/billing/providers` | Create an insurance provider |
| PATCH | `/api/v1/billing/providers/{id}` | Update an insurance provider |
| GET | `/api/v1/billing/overview` | Get billing overview |
| GET | `/api/v1/billing/settings` | Get billing settings |
| PUT | `/api/v1/billing/settings` | Update billing settings |
| GET | `/api/v1/billing/audit-logs` | List billing audit logs |
| GET | `/api/v1/billing/notifications` | List billing notifications |
| PATCH | `/api/v1/billing/notifications/{id}/read` | Mark notification as read |
| POST | `/api/v1/billing/notifications/mark-all-read` | Mark all notifications as read |
| DELETE | `/api/v1/billing/notifications/{id}` | Delete a notification |
| GET | `/api/v1/billing/notifications/preferences` | Get notification preferences |
| PUT | `/api/v1/billing/notifications/preferences` | Update notification preferences |
| GET | `/api/v1/billing/analytics` | Get financial analytics |
| GET | `/api/v1/billing/analytics/export` | Export financial analytics |
| GET | `/api/v1/billing/invoices` | List invoices |
| POST | `/api/v1/billing/invoices` | Create an invoice |
| POST | `/api/v1/billing/invoices/{id}/pay` | Record invoice payment |
| GET | `/api/v1/billing/invoices/{id}/payments/{referenceId}/receipt/pdf` | Download payment receipt |
| POST | `/api/v1/billing/invoices/{id}/payments/{referenceId}/refund` | Refund a payment |
| POST | `/api/v1/billing/invoices/{id}/payments/{referenceId}/verify` | Verify a payment |
| GET | `/api/v1/billing/claims` | List insurance claims |
| POST | `/api/v1/billing/claims` | Create an insurance claim |
| PATCH | `/api/v1/billing/claims/{id}` | Update an insurance claim |
| POST | `/api/v1/billing/claims/{id}/settle` | Settle an insurance claim |
| POST | `/api/v1/billing/claims/{id}/documents` | Upload a claim document |

## Admin

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/support-requests` | List support requests for administrators |
| PATCH | `/api/v1/admin/support-requests/{id}` | Update a support request |
| GET | `/api/v1/admin/departments` | List departments |
| POST | `/api/v1/admin/departments` | Create a department |
| PATCH | `/api/v1/admin/departments/{id}/toggle` | Toggle department status |
| GET | `/api/v1/admin/doctors` | List doctors |
| PATCH | `/api/v1/admin/doctors/{id}/availability` | Update doctor availability |
| GET | `/api/v1/admin/users` | List users |
| PATCH | `/api/v1/admin/users/{id}/toggle` | Toggle user access |
| GET | `/api/v1/admin/audit-logs` | List audit events |

## Response conventions

- Successful responses generally return a `data` property.
- Errors are normalized by the centralized error middleware and include an error code and message.
- Monetary values use integer minor units (for example, paise/cents) in the billing domain.
- Dates are serialized as ISO-8601 timestamps unless a route explicitly returns a formatted label.

## Security and access

- Login, demo login and patient registration are public entry points; other endpoints enforce authentication as implemented in route middleware.
- Individual route modules define role allow-lists. Consult the route's `requireRoles(...)` declaration before integrating a new client.
- Do not infer authorization from the endpoint catalogue; the source code remains authoritative.

## OpenAPI

See [`openapi.yaml`](./openapi.yaml) for a machine-readable OpenAPI 3.1 outline. The OpenAPI file is an initial contract catalogue; request/response schemas should be expanded alongside future endpoint changes.
