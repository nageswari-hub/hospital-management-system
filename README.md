# MedCore HMS — Hospital Management System

Full-stack Hospital Management System built with **React 19 + TypeScript + Tailwind CSS v4**, **Node.js + Express + Zod + JWT RBAC**, and **MongoDB Atlas Cloud (Mongoose 8)** with **8 role-based dashboards** and a complete **Phase-by-Phase Blueprint PDF**.

## 8 Interactive Dashboards
1. **Hospital Admin / Director Dashboard** (`/dashboard/admin`) — Enterprise KPIs, department revenue, ward utilization, staff RBAC & immutable audit trail
2. **Doctor Clinical Dashboard** (`/dashboard/doctor`) — OPD/Emergency queue, ICD-10 consultation, atomic E-Rx & lab test ordering
3. **Reception & OPD Dashboard** (`/dashboard/reception`) — Auto-MRN patient registration, token queue & appointment check-in
4. **Nurse & Ward Bed Dashboard** (`/dashboard/nurse`) — Visual ICU/General/Private/Maternity bed matrix, atomic admit/discharge & vital signs monitoring
5. **Lab & Diagnostics Dashboard** (`/dashboard/lab`) — Sample lifecycle (`ORDERED -> COLLECTED -> PROCESSING -> COMPLETED`) & critical flags
6. **Pharmacy & Inventory Dashboard** (`/dashboard/pharmacy`) — E-Prescription fulfillment with atomic stock deduction & low-stock/expiry alerts
7. **Billing & Insurance Claims Dashboard** (`/dashboard/billing`) — Minor-unit integer invoices, UPI/Card/Cash payments & TPA claims
8. **Patient Health Portal Dashboard** (`/dashboard/patient`) — Self-service booking, lab reports, prescriptions & bill payments

The informational **Phases & Tech Stack Blueprint** is available at `/architecture`; it is not an operational dashboard.

See [the hospital workflow review](docs/HOSPITAL_WORKFLOW.md) for role access, existing features, workflow gaps, implemented handoffs, and steps to review each workflow.

## Quick Start
```bash
# 1. Install dependencies
npm install

# 2. Configure MongoDB Atlas (optional: runs in ReplicaSet fallback if .env URI is placeholder)
copy .env.example .env

# 3. Run API + React Web simultaneously
npm run dev
```

- Web App: http://localhost:5173
- API Health: http://localhost:5000/api/v1/health
- Default password for seeded accounts: `Hospital@123` (or use the 1-click **Role Dashboard Launcher** on the login page)
- Complete Engineering & Phase-by-Phase Blueprint PDF: `Hospital_Management_System_Complete_Blueprint.pdf`
