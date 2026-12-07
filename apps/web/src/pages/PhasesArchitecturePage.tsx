import { useEffect, useState } from 'react';
import { Database, Layers, Server, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiRequest } from '../lib/api';
import type { DashboardOverview } from '../lib/types';

const PHASES = [
  {
    phase: 'Phase 0 — Foundation, Repo & MongoDB Atlas Cloud Provisioning',
    techStack: 'Node.js 24, TypeScript 5.7, npm Workspaces, MongoDB Atlas M0/M10, Mongoose 8, Helmet, Zod',
    processor: '1) Provision MongoDB Atlas Cluster & SRV URI -> 2) Configure TLS + IP Whitelist + DB User -> 3) Bootstrap Express API + Zod env validation -> 4) Verify /api/v1/health connection pool',
    deliverables: 'Monorepo scaffold, .env.example, Atlas connector with ReplicaSet fallback, CI typecheck & build scripts',
  },
  {
    phase: 'Phase 1 — Identity, RBAC Security & Master Setup',
    techStack: 'JWT (HS256), bcryptjs, RBAC Middleware, AuditLog Collection, React Router 7',
    processor: '1) Hash passwords with bcrypt -> 2) Authenticate credentials & issue signed role JWT -> 3) Enforce requireRoles() per API route -> 4) Write immutable AuditLog events on every mutation',
    deliverables: '8-role Auth & Demo Switcher, Staff RBAC Matrix, Department & Doctor Master Catalog, Admin Executive Dashboard',
  },
  {
    phase: 'Phase 2 — Patient Registration, OPD Queue & Clinical Consultation',
    techStack: 'React 19, Tailwind CSS v4, Mongoose Transactions, Text/Compound Indexes',
    processor: '1) Auto-generate unique MRN on registration -> 2) Issue OPD/Emergency Token -> 3) Doctor captures ICD-10 diagnosis -> 4) Atomic transaction saves Consultation + E-Prescription + Lab Orders simultaneously',
    deliverables: 'Reception & OPD Dashboard, Doctor Clinical Dashboard, Patient Search & Medical History Timeline',
  },
  {
    phase: 'Phase 3 — Inpatient Ward, Bed Management & Nursing Vitals',
    techStack: 'MongoDB Multi-Document Transactions, WardBed & VitalRecord Collections, Visual Bed Grid',
    processor: '1) Lock selected AVAILABLE bed in session -> 2) Assign patient & flip careStatus=IPD atomically -> 3) Stream BP/SpO2/HR vitals -> 4) Discharge transaction frees bed & marks patient DISCHARGED',
    deliverables: 'Nurse & Ward Bed Dashboard, ICU/General/Private/Maternity/Pediatric Bed Matrix, Vitals Monitor',
  },
  {
    phase: 'Phase 4 — Diagnostics Lab & Pharmacy Inventory Transactions',
    techStack: 'LabOrder Workflow State Machine, Medicine Batch/Expiry Indexes, Atomic Stock Decrement',
    processor: '1) Track lab samples ORDERED -> COLLECTED -> PROCESSING -> COMPLETED -> 2) Flag CRITICAL results -> 3) Pharmacist dispenses Rx inside MongoDB transaction -> 4) Validate & decrement Medicine.stockQty atomically',
    deliverables: 'Lab & Diagnostics Dashboard, Pharmacy & Inventory Dashboard, Low-Stock & Expiry Alerts',
  },
  {
    phase: 'Phase 5 — Billing Ledger, Insurance Claims & Patient Self-Service Portal',
    techStack: 'Integer Minor-Unit Accounting (INR Paise), Invoice/Payment/Claim Collections, SVG Analytics',
    processor: '1) Aggregate consultation, bed, lab & pharmacy charges -> 2) Compute tax/discount in integer paise -> 3) Record UPI/Card/Cash/Online Gateway payments -> 4) Track TPA Insurance Claims & Patient Portal access',
    deliverables: 'Billing & Claims Dashboard, Patient Health Portal, Department Revenue Charts',
  },
  {
    phase: 'Phase 6 — Automated Testing, Blueprint PDF & Production Readiness',
    techStack: 'node:test Integration Suite, MongoMemoryReplSet, Python ReportLab PDF Generator',
    processor: '1) Run automated RBAC & atomic transaction tests -> 2) Typecheck & build API + Web bundles -> 3) Generate multi-page Engineering & Phases Blueprint PDF -> 4) Deploy API + Static Web + Atlas Backups',
    deliverables: 'Hospital_Management_System_Complete_Blueprint.pdf, Automated API Tests, Atlas Setup Runbook',
  },
];

export function PhasesArchitecturePage() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);

  useEffect(() => {
    apiRequest<DashboardOverview>('/dashboard/overview').then(setOverview).catch(() => {});
  }, []);

  return (
    <AppShell
      title="Implementation Phases, Tech Stack & Architecture"
      subtitle="Clear phase-by-phase tech stack, processing workflows & MongoDB Atlas Cloud design (also stored in PDF)"
      dbStatus={overview?.dbStatus}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
          <Layers className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-semibold text-slate-900">Frontend Tier</div>
            <p className="text-xs text-slate-600 mt-1">
              React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + React Router 7 + Custom SVG Charts across 8 role portals.
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
          <Server className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-semibold text-slate-900">API & Processor Tier</div>
            <p className="text-xs text-slate-600 mt-1">
              Node.js 24 + Express + TypeScript + Zod Validation + JWT RBAC + Helmet + Rate Limiting on /api/v1.
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
          <Database className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-semibold text-slate-900">MongoDB Atlas Cloud Tier</div>
            <p className="text-xs text-slate-600 mt-1">
              14 Mongoose Collections, Compound & Unique Indexes, ACID Multi-Document Transactions & Audit Trail.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {PHASES.map((p) => (
          <div key={p.phase} className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2942]">
              <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
              <span>{p.phase}</span>
            </div>
            <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                <div className="font-semibold text-slate-700 uppercase text-[10px] mb-1">Tech Stack</div>
                <div className="text-slate-800">{p.techStack}</div>
              </div>
              <div className="p-3 rounded-lg bg-teal-50/50 border border-teal-100">
                <div className="font-semibold text-teal-800 uppercase text-[10px] mb-1">Execution Process / Processor</div>
                <div className="text-slate-800">{p.processor}</div>
              </div>
              <div className="p-3 rounded-lg bg-indigo-50/40 border border-indigo-100">
                <div className="font-semibold text-indigo-900 uppercase text-[10px] mb-1">Deliverables & Exit Gate</div>
                <div className="text-slate-800">{p.deliverables}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
