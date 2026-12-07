from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.graphics.shapes import Drawing, Line, Rect, String
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY = colors.HexColor("#0F2942")
TEAL = colors.HexColor("#0D9488")
LIGHT_BG = colors.HexColor("#F1F5F9")
ALT_ROW = colors.HexColor("#F4FBF9")
SLATE = colors.HexColor("#334155")
MUTED = colors.HexColor("#64748B")
BORDER = colors.HexColor("#CBD5E1")

OUTPUT_PATH = Path(__file__).resolve().parent.parent / "Hospital_Management_System_Complete_Blueprint.pdf"


def build_styles():
    base = getSampleStyleSheet()
    return {
        "eyebrow": ParagraphStyle(
            "Eyebrow",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            textColor=TEAL,
            spaceAfter=6,
        ),
        "cover_title": ParagraphStyle(
            "CoverTitle",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=28,
            leading=34,
            textColor=NAVY,
            alignment=0,
            spaceAfter=10,
        ),
        "cover_sub": ParagraphStyle(
            "CoverSub",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=17,
            textColor=TEAL,
            spaceAfter=6,
        ),
        "h1": ParagraphStyle(
            "H1",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=17,
            leading=22,
            textColor=NAVY,
            spaceBefore=4,
            spaceAfter=10,
        ),
        "h2": ParagraphStyle(
            "H2",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=16,
            textColor=TEAL,
            spaceBefore=12,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "Body",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=14,
            textColor=SLATE,
            spaceAfter=6,
        ),
        "bullet": ParagraphStyle(
            "Bullet",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=14,
            textColor=SLATE,
            leftIndent=12,
            spaceAfter=4,
        ),
        "cell": ParagraphStyle(
            "Cell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.0,
            leading=11.2,
            textColor=SLATE,
        ),
        "cell_bold": ParagraphStyle(
            "CellBold",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.0,
            leading=11.2,
            textColor=NAVY,
        ),
        "header_cell": ParagraphStyle(
            "HeaderCell",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.2,
            leading=11.2,
            textColor=colors.white,
        ),
        "code": ParagraphStyle(
            "Code",
            parent=base["Normal"],
            fontName="Courier",
            fontSize=8.2,
            leading=12,
            textColor=NAVY,
            backColor=LIGHT_BG,
            borderPadding=6,
            spaceAfter=6,
        ),
    }


def make_architecture_diagram() -> Drawing:
    d = Drawing(470, 195)
    # Top row: 2 portal boxes
    d.add(Rect(10, 140, 205, 42, rx=6, ry=6, fillColor=TEAL, strokeColor=TEAL))
    d.add(String(112.5, 164, "React 19 + Tailwind Web Portal", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9.5, fillColor=colors.white))
    d.add(String(112.5, 150, "8 Role-Based Dashboards + SVG Charts", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=colors.white))

    d.add(Rect(255, 140, 205, 42, rx=6, ry=6, fillColor=TEAL, strokeColor=TEAL))
    d.add(String(357.5, 164, "Patient Self-Service & Mobile API", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9.5, fillColor=colors.white))
    d.add(String(357.5, 150, "Appointments, Reports & Online Payments", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=colors.white))

    # Connectors top -> middle
    d.add(Line(112.5, 140, 112.5, 125, strokeColor=TEAL, strokeWidth=1.5))
    d.add(Line(357.5, 140, 357.5, 125, strokeColor=TEAL, strokeWidth=1.5))
    d.add(Line(112.5, 125, 357.5, 125, strokeColor=TEAL, strokeWidth=1.5))
    d.add(Line(235, 125, 235, 112, strokeColor=TEAL, strokeWidth=1.5))

    # Middle tier: Express API
    d.add(Rect(75, 70, 320, 42, rx=6, ry=6, fillColor=NAVY, strokeColor=NAVY))
    d.add(String(235, 94, "Node.js 24 + Express + TypeScript REST API (/api/v1)", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9.5, fillColor=colors.white))
    d.add(String(235, 80, "JWT Auth + 8-Role RBAC + Zod Validation + Helmet + Rate Limit", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=colors.white))

    # Connectors middle -> bottom
    d.add(Line(235, 70, 235, 56, strokeColor=TEAL, strokeWidth=1.5))
    d.add(Line(112.5, 56, 357.5, 56, strokeColor=TEAL, strokeWidth=1.5))
    d.add(Line(112.5, 56, 112.5, 44, strokeColor=TEAL, strokeWidth=1.5))
    d.add(Line(357.5, 56, 357.5, 44, strokeColor=TEAL, strokeWidth=1.5))

    # Bottom tier: MongoDB Atlas + Services
    d.add(Rect(10, 2, 205, 42, rx=6, ry=6, fillColor=TEAL, strokeColor=TEAL))
    d.add(String(112.5, 26, "MongoDB Atlas Cloud (Mongoose 8)", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9.5, fillColor=colors.white))
    d.add(String(112.5, 12, "14 Collections + Indexes + ACID Txns", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=colors.white))

    d.add(Rect(255, 2, 205, 42, rx=6, ry=6, fillColor=TEAL, strokeColor=TEAL))
    d.add(String(357.5, 26, "Audit Trail + Lab + Billing Engine", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9.5, fillColor=colors.white))
    d.add(String(357.5, 12, "Minor-Unit Ledger + TPA Claims + Alerts", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=colors.white))

    return d


def styled_table(rows, col_widths, styles, vpad=4.5):
    formatted = []
    for idx, row in enumerate(rows):
        formatted_row = []
        for c_idx, cell in enumerate(row):
            if idx == 0:
                formatted_row.append(Paragraph(str(cell), styles["header_cell"]))
            elif c_idx == 0:
                formatted_row.append(Paragraph(str(cell), styles["cell_bold"]))
            else:
                formatted_row.append(Paragraph(str(cell), styles["cell"]))
        formatted.append(formatted_row)

    tbl = Table(formatted, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ALT_ROW]),
                ("GRID", (0, 0), (-1, -1), 0.35, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), vpad),
                ("BOTTOMPADDING", (0, 0), (-1, -1), vpad),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return tbl


def draw_header_footer(canvas, doc):
    canvas.saveState()
    page_num = canvas.getPageNumber()
    width, height = A4
    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(18 * mm, 14 * mm, width - 18 * mm, 14 * mm)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 9.5 * mm, "MedCore HMS | Hospital Management System Engineering & Implementation Blueprint")
    canvas.drawRightString(width - 18 * mm, 9.5 * mm, f"Page {page_num}")
    canvas.restoreState()


def generate_pdf():
    styles = build_styles()
    doc = SimpleDocTemplate(
        str(OUTPUT_PATH),
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=20 * mm,
        title="MedCore HMS — Complete Engineering & Phase Implementation Blueprint",
    )

    story = []

    # Cover Page
    story.append(Spacer(1, 10))
    story.append(Paragraph("MEDCORE HOSPITAL MANAGEMENT SYSTEM", styles["eyebrow"]))
    story.append(Paragraph("Complete Implementation,<br/>Dashboards &amp; MongoDB Atlas Blueprint", styles["cover_title"]))
    story.append(Paragraph("React 19 + TypeScript + Node.js + Express + MongoDB Atlas Cloud", styles["cover_sub"]))
    story.append(
        Paragraph(
            "8 Role-Based Dashboards | Atomic Multi-Document Transactions | Phase 0-6 Execution Processors",
            styles["body"],
        )
    )
    story.append(Spacer(1, 18))
    story.append(make_architecture_diagram())
    story.append(Spacer(1, 20))
    story.append(
        Paragraph(
            "This blueprint documents the implemented Hospital Management System located at <b>D:\\hospital management</b>. "
            "It includes the clear tech stack and execution processor for every implementation phase (Phases 0 through 6), "
            "all 8 role-specific dashboards, MongoDB Atlas Cloud schema &amp; indexes, RBAC permission boundaries, REST API "
            "contracts, automated testing strategy, and deployment runbook.",
            styles["body"],
        )
    )
    story.append(Spacer(1, 10))
    story.append(Paragraph("Project Folder: D:\\hospital management | Version 1.0 | Production Baseline", styles["body"]))
    story.append(PageBreak())

    # Section 01: Executive Scope & Tech Stack
    story.append(Paragraph("01 | Executive Scope &amp; Technology Stack Baseline", styles["h1"]))
    story.append(
        Paragraph(
            "MedCore HMS is built as a modular monorepo unifying clinical operations, diagnostics, inpatient wards, "
            "pharmacy inventory, billing/insurance, and patient self-service over a single MongoDB Atlas Cloud database.",
            styles["body"],
        )
    )
    story.append(
        styled_table(
            [
                ["Layer", "Technology Baseline", "Purpose &amp; Architectural Rationale"],
                ["Frontend UI", "React 19 + Vite 6 + TypeScript + Tailwind CSS v4", "Fast SPA bundling, strict type safety, responsive clinical SaaS UI across 8 dashboards"],
                ["Routing &amp; Icons", "React Router v7 + Lucide React + Custom SVG Charts", "Role-aware navigation guards, zero-dependency crisp SVG donut/bar analytics"],
                ["Backend API", "Node.js 24 + Express 4 + TypeScript (tsx / tsc)", "Modular REST API (/api/v1) with centralized error handling and async wrappers"],
                ["Validation &amp; Security", "Zod + JWT (HS256) + bcryptjs + Helmet + Rate Limit", "Boundary schema validation, password hashing, strict CORS &amp; RBAC middleware"],
                ["Cloud Database", "MongoDB Atlas Cloud (M0/M10+) + Mongoose 8 ODM", "SRV TLS connection, compound/unique indexes, ACID multi-document transactions"],
                ["Local Fallback", "MongoMemoryReplSet (1-node Replica Set)", "Enables offline/sandbox testing with full ACID transaction support if Atlas URI is unset"],
                ["Testing &amp; Docs", "node:test Integration Suite + Python ReportLab", "Automated RBAC &amp; stock-transaction tests + reproducible engineering PDF blueprint"],
            ],
            [85, 165, 220],
            styles,
        )
    )
    story.append(Spacer(1, 12))

    # Section 02: System Architecture & Folder Structure
    story.append(Paragraph("02 | System Architecture &amp; Workspace Layout", styles["h1"]))
    story.append(
        Paragraph(
            "<b>Design Principles:</b> (1) Strict API boundary — browsers never access MongoDB directly. "
            "(2) Role-Based Access Control (RBAC) enforced on every Express route via JWT claims. "
            "(3) Financial amounts stored as integer minor units (INR paise) to prevent floating-point drift. "
            "(4) Critical clinical and stock mutations execute inside MongoDB ACID sessions.",
            styles["body"],
        )
    )
    story.append(
        styled_table(
            [
                ["Path", "Responsibility"],
                ["apps/api/src/config/", "Zod/dotenv environment loader (env.ts) &amp; MongoDB Atlas + ReplicaSet connector (database.ts)"],
                ["apps/api/src/models/", "14 Mongoose schemas with unique, compound, and text indexes"],
                ["apps/api/src/middleware/", "JWT authentication, requireRoles() RBAC guard, Zod body validation &amp; error handler"],
                ["apps/api/src/routes/", "10 REST routers: auth, dashboard, patients, appointments, clinical, wards, lab, pharmacy, billing, admin"],
                ["apps/api/src/seed/", "Realistic multi-department hospital seed script (10 users, 6 patients, 12 beds, meds, labs, invoices)"],
                ["apps/api/src/tests/", "Automated API integration test suite verifying health, RBAC &amp; atomic stock transactions"],
                ["apps/web/src/pages/", "Login launcher + 8 role dashboards + Phases &amp; Architecture interactive blueprint page"],
                ["docs/ &amp; scripts/", "MongoDB Atlas Cloud setup guide (MONGODB_ATLAS_SETUP.md) &amp; PDF generator script"],
            ],
            [135, 335],
            styles,
        )
    )
    story.append(PageBreak())

    # Section 03: Phase-by-Phase Implementation Plan (Tech Stack + Processor)
    story.append(Paragraph("03 | Phase-by-Phase Implementation Plan (Tech Stack &amp; Processor)", styles["h1"]))
    story.append(
        Paragraph(
            "Each delivery phase defines its exact <b>Technology Stack</b>, <b>Execution Processor</b> (step-by-step "
            "data processing pipeline), and concrete <b>Deliverables</b>.",
            styles["body"],
        )
    )
    story.append(
        styled_table(
            [
                ["Phase", "Tech Stack", "Processor / Step-by-Step Execution Flow", "Deliverables"],
                [
                    "Phase 0\nFoundation &amp; Atlas Cloud",
                    "Node 24, TS 5.7, npm Workspaces, MongoDB Atlas, Mongoose 8, Helmet",
                    "1. Provision MongoDB Atlas M0/M10 cluster &amp; SRV URI.<br/>2. Configure TLS, DB user &amp; IP allowlist.<br/>3. Initialize Express API + Zod env parser.<br/>4. Verify /api/v1/health reports connected state.",
                    "Monorepo scaffold, .env.example, database.ts connector, Atlas setup guide",
                ],
                [
                    "Phase 1\nIdentity, RBAC &amp; Admin",
                    "JWT, bcryptjs, requireRoles(), AuditLog, React Router 7",
                    "1. Hash passwords with bcrypt (10 rounds).<br/>2. Issue role-scoped JWT on login/demo-login.<br/>3. Enforce RBAC per endpoint.<br/>4. Log every mutation into AuditLog collection.",
                    "Auth API, 8-role launcher, Department &amp; Doctor masters, Admin Dashboard",
                ],
                [
                    "Phase 2\nOPD Queue &amp; Clinical Rx",
                    "React 19, Tailwind v4, Mongoose ACID Session, Text Indexes",
                    "1. Register patient &amp; generate unique MRN.<br/>2. Issue OPD/Emergency token.<br/>3. Doctor records ICD-10 notes.<br/>4. Atomic txn creates Consultation + Prescription + LabOrders &amp; marks appointment COMPLETED.",
                    "Reception Dashboard, Doctor Dashboard, Patient Search &amp; Queue",
                ],
                [
                    "Phase 3\nInpatient Wards &amp; Vitals",
                    "MongoDB Transactions, WardBed &amp; VitalRecord models, Bed Grid UI",
                    "1. Lock AVAILABLE bed inside transaction.<br/>2. Assign patient &amp; set careStatus=IPD.<br/>3. Stream BP/HR/SpO2/Temp vitals.<br/>4. Discharge txn frees bed &amp; sets careStatus=DISCHARGED.",
                    "Nurse &amp; Ward Dashboard, 12-bed ICU/General/Private matrix, Vitals feed",
                ],
                [
                    "Phase 4\nLab &amp; Pharmacy Engine",
                    "LabOrder state machine, Medicine SKU/Expiry indexes, Atomic $inc",
                    "1. Advance lab sample ORDERED -&gt; COLLECTED -&gt; PROCESSING -&gt; COMPLETED.<br/>2. Flag CRITICAL values.<br/>3. Pharmacist dispenses Rx in ACID txn.<br/>4. Validate stock &amp; deduct Medicine.stockQty atomically.",
                    "Lab Diagnostics Dashboard, Pharmacy &amp; Stock Dashboard, Low-stock alerts",
                ],
                [
                    "Phase 5\nBilling, Claims &amp; Portal",
                    "Minor-unit integer ledger, Invoice/Claim models, SVG Analytics",
                    "1. Aggregate OPD/Bed/Lab/Rx charges in integer paise.<br/>2. Compute tax &amp; discounts.<br/>3. Record UPI/Card/Cash/Online Gateway payments.<br/>4. Track TPA insurance claims &amp; patient self-service.",
                    "Billing &amp; Claims Dashboard, Patient Health Portal, Revenue Charts",
                ],
                [
                    "Phase 6\nTesting, PDF &amp; Deploy",
                    "node:test, ReplSet, ReportLab PDF, Vite build",
                    "1. Run automated RBAC &amp; atomic stock tests.<br/>2. Execute tsc --noEmit &amp; production builds.<br/>3. Generate Blueprint PDF.<br/>4. Deploy API behind HTTPS proxy + CDN web + Atlas backups.",
                    "Passing test suite, production dist bundles, Blueprint PDF",
                ],
            ],
            [72, 100, 193, 105],
            styles,
        )
    )
    story.append(PageBreak())

    # Section 04: 8 Dashboards Matrix
    story.append(Paragraph("04 | Multi-Dashboard Architecture (8 Role-Based Portals)", styles["h1"]))
    story.append(
        Paragraph(
            "Every hospital department receives a dedicated, permission-scoped dashboard sharing a unified AppShell, "
            "KPI cards, accessible SVG charts, and real-time MongoDB Atlas aggregations.",
            styles["body"],
        )
    )
    story.append(
        styled_table(
            [
                ["Dashboard Portal", "Route", "Primary KPIs, Charts &amp; Interactive Workflows"],
                ["1. Hospital Admin / Director", "/dashboard/admin", "Total patients, IPD count, bed occupancy %, revenue vs dues, critical alerts, dept revenue &amp; ward utilization charts, staff RBAC toggle, audit log stream"],
                ["2. Doctor / Clinician", "/dashboard/doctor", "Live OPD/Emergency queue, allergy alerts, one-click Consult &amp; Prescribe modal (ICD-10 + E-Rx + Lab orders), recent diagnostic lab flags"],
                ["3. Reception &amp; Front Desk", "/dashboard/reception", "Auto-MRN patient registration, live patient search, OPD token generation, check-in desk, doctor shift &amp; consultation fee schedule"],
                ["4. Nurse &amp; Ward Beds", "/dashboard/nurse", "Visual ICU/General/Private/Maternity/Pediatric bed grid, atomic patient admission &amp; discharge, vital signs capture (BP, HR, SpO2, Temp)"],
                ["5. Lab &amp; Diagnostics", "/dashboard/lab", "Sample lifecycle workflow (Ordered -&gt; Collected -&gt; Processing -&gt; Completed), reference-range result verification, CRITICAL flag alerts, specialty donut chart"],
                ["6. Pharmacy &amp; Inventory", "/dashboard/pharmacy", "Pending E-Prescription fulfillment queue, atomic stock deduction on dispense, batch/expiry ledger, low-stock alerts, +50 unit restock action"],
                ["7. Billing &amp; Insurance", "/dashboard/billing", "Total collected vs outstanding dues, itemized invoice builder, UPI/Card/Cash payment collection, department revenue chart, TPA claim approval"],
                ["8. Patient Health Portal", "/dashboard/patient", "Personal latest vitals banner, upcoming appointments, online doctor booking, verified lab reports, active prescriptions, online bill payment"],
            ],
            [110, 108, 252],
            styles,
        )
    )
    story.append(Spacer(1, 14))

    # Section 05: RBAC Matrix & Workflows
    story.append(Paragraph("05 | Role-Permission Matrix &amp; Core Operational Workflows", styles["h1"]))
    story.append(
        styled_table(
            [
                ["Role", "Read Scope", "Create / Update Operations", "Restricted From"],
                ["ADMIN", "System-wide analytics, users, audit logs", "Departments, staff status toggle, all clinical/billing", "None (Superuser)"],
                ["DOCTOR", "Patients, appointments, labs, beds, meds", "Consultations, E-Prescriptions, Lab Orders, Bed admit", "User RBAC, billing reconciliation"],
                ["RECEPTIONIST", "Patients, doctors, appointments, beds", "Register patients, book OPD tokens, check-in, invoices", "Clinical notes, lab verification, dispense"],
                ["NURSE", "Patients, beds, vitals, consultations", "Admit/discharge ward beds, record vital signs", "Staff RBAC, pharmacy dispense, billing"],
                ["LAB_TECH", "Patients, lab orders", "Advance sample stage, publish &amp; flag lab results", "Prescriptions, billing, ward beds"],
                ["PHARMACIST", "Medicines, prescriptions, patients", "Add/restock medicines, dispense Rx atomically", "Clinical diagnosis, ward beds, RBAC"],
                ["BILLING", "Invoices, claims, patients, beds", "Generate invoices, record payments, approve claims", "Clinical notes, pharmacy dispense"],
                ["PATIENT", "Own profile, visits, labs, Rx, bills", "Book own appointment, cancel own visit, pay own bill", "Other patients' records, all staff routes"],
            ],
            [80, 125, 150, 115],
            styles,
            vpad=3.2,
        )
    )
    story.append(Spacer(1, 10))
    story.append(Paragraph("Representative End-to-End Workflows", styles["h2"]))
    story.append(Paragraph("• <b>OPD-to-Pharmacy Flow:</b> Reception registers Patient (MRN) -&gt; Books Token -&gt; Checks In -&gt; Doctor submits Consultation + E-Rx -&gt; Pharmacist atomically dispenses &amp; deducts stock.", styles["bullet"]))
    story.append(Paragraph("• <b>IPD Admission Flow:</b> Nurse/Doctor selects AVAILABLE WardBed -&gt; MongoDB Transaction occupies bed &amp; updates Patient.careStatus=IPD -&gt; Vitals streamed -&gt; Discharge frees bed.", styles["bullet"]))
    story.append(Paragraph("• <b>Diagnostics Flow:</b> Doctor orders LabTest -&gt; Lab Tech moves ORDERED -&gt; COLLECTED -&gt; PROCESSING -&gt; COMPLETED with HIGH/LOW/CRITICAL flag -&gt; Visible immediately on Doctor &amp; Patient portals.", styles["bullet"]))
    story.append(PageBreak())

    # Section 06: MongoDB Atlas Cloud Data Model
    story.append(Paragraph("06 | MongoDB Atlas Cloud Data Model (14 Collections)", styles["h1"]))
    story.append(
        styled_table(
            [
                ["Collection", "Key Fields &amp; References"],
                ["users", "_id, email (unique), passwordHash, fullName, role (8 enums), phone, departmentId, status, lastLoginAt"],
                ["departments", "_id, code (unique), name, floor, headDoctorName, phoneExtension, active"],
                ["doctors", "_id, userId (unique), employeeNo (unique), fullName, departmentId, specialization, consultationFeeMinor, shiftLabel"],
                ["patients", "_id, userId, mrn (unique), fullName, dateOfBirth, gender, bloodGroup, phone, allergies[], emergencyContact, insurance, careStatus"],
                ["appointments", "_id, tokenNumber (unique), patientId, doctorId, departmentId, scheduledAt, slotLabel, visitType, priority, status"],
                ["consultations", "_id, appointmentId (unique), patientId, doctorId, chiefComplaint, clinicalNotes, diagnosisCode, diagnosisName, followUpDate"],
                ["wardbeds", "_id, bedCode (unique), wardName, wardType, floor, dailyRateMinor, status, currentPatientId, admittedAt, assignedNurseName"],
                ["vitalrecords", "_id, patientId, recordedByName, bpSystolic, bpDiastolic, heartRate, spo2, temperatureC, respiratoryRate, notes"],
                ["laborders", "_id, orderCode (unique), patientId, doctorId, testName, category, priority, sampleStatus, resultValue, referenceRange, flag, priceMinor"],
                ["medicines", "_id, sku (unique), name, genericName, category, batchNo, expiryDate, stockQty, reorderLevel, unitPriceMinor, manufacturer"],
                ["prescriptions", "_id, rxNumber (unique), patientId, doctorId, consultationId, items[{medicineId, dosage, frequency, quantity}], status"],
                ["invoices", "_id, invoiceNumber (unique), patientId, departmentName, items[], subtotalMinor, taxMinor, totalMinor, paidMinor, status, payments[]"],
                ["insuranceclaims", "_id, claimNumber (unique), invoiceId, patientId, providerName, policyNumber, claimedMinor, approvedMinor, status"],
                ["auditlogs", "_id, actorId, actorName, actorRole, action, entityType, entityId, summary, createdAt"],
            ],
            [105, 365],
            styles,
            vpad=3.0,
        )
    )
    story.append(Spacer(1, 8))

    # Section 07: Integrity, Indexes & ACID Transactions
    story.append(Paragraph("07 | Database Integrity, Indexes &amp; ACID Transactions", styles["h1"]))
    story.append(Paragraph("• <b>Unique Indexes:</b> users.email, departments.code, doctors.userId, doctors.employeeNo, patients.mrn, appointments.tokenNumber, consultations.appointmentId, wardbeds.bedCode, laborders.orderCode, medicines.sku, prescriptions.rxNumber, invoices.invoiceNumber, insuranceclaims.claimNumber.", styles["bullet"]))
    story.append(Paragraph("• <b>Compound &amp; Query Indexes:</b> users(role, status), appointments(doctorId, scheduledAt, status), laborders(sampleStatus, priority, createdAt), medicines(stockQty, expiryDate), auditlogs(createdAt desc).", styles["bullet"]))
    story.append(Paragraph("• <b>ACID Multi-Document Transactions (mongoose.startSession):</b>", styles["bullet"]))
    story.append(Paragraph("  1. <i>Clinical Consultation:</i> Atomically saves Consultation, creates Prescription, creates LabOrders, and marks Appointment COMPLETED.", styles["bullet"]))
    story.append(Paragraph("  2. <i>Ward Bed Admission/Discharge:</i> Atomically locks WardBed status and updates Patient.careStatus between OPD/IPD/DISCHARGED.", styles["bullet"]))
    story.append(Paragraph("  3. <i>Pharmacy Dispense:</i> Verifies sufficient Medicine.stockQty for every line item, decrements inventory, and marks Prescription DISPENSED.", styles["bullet"]))
    story.append(Paragraph("• <b>Financial Precision:</b> All monetary fields (consultationFeeMinor, dailyRateMinor, unitPriceMinor, totalMinor, paidMinor) are stored as integer minor units (INR paise).", styles["bullet"]))
    story.append(PageBreak())

    # Section 08: REST API Contracts
    story.append(Paragraph("08 | REST API Contracts (/api/v1)", styles["h1"]))
    story.append(
        styled_table(
            [
                ["Method", "Endpoint", "Allowed Roles", "Behavior"],
                ["GET", "/api/v1/health", "Public", "Service status &amp; live MongoDB Atlas / ReplicaSet telemetry"],
                ["POST", "/api/v1/auth/login", "Public", "Email/password auth returning signed JWT &amp; scoped profile"],
                ["POST", "/api/v1/auth/demo-login", "Public", "One-click role session launcher for evaluation"],
                ["GET", "/api/v1/dashboard/overview", "Authenticated", "Aggregated hospital KPIs, chart series &amp; recent audit logs"],
                ["GET/POST", "/api/v1/patients", "Staff Roles", "Search by name/MRN/phone; register patient with auto-MRN"],
                ["GET", "/api/v1/patients/my-portal", "PATIENT", "Scoped own appointments, vitals, lab reports, Rx &amp; invoices"],
                ["GET/POST", "/api/v1/appointments", "Staff / Patient", "List queue or generate new OPD/Emergency token"],
                ["PATCH", "/api/v1/appointments/:id/status", "Staff / Patient", "Check-in, consultation start, completion or cancellation"],
                ["POST", "/api/v1/clinical/consultations", "DOCTOR / ADMIN", "Atomic transaction: notes + E-Prescription + Lab Orders"],
                ["GET", "/api/v1/wards/beds", "Clinical / Billing", "Full ward &amp; bed matrix with occupied patient details"],
                ["POST", "/api/v1/wards/beds/:id/admit", "NURSE / DOCTOR", "Atomic admission transaction updating bed + patient IPD status"],
                ["POST", "/api/v1/wards/beds/:id/discharge", "NURSE / DOCTOR", "Atomic discharge transaction freeing bed + marking DISCHARGED"],
                ["GET/POST", "/api/v1/wards/vitals", "NURSE / DOCTOR", "Stream &amp; record BP, HR, SpO2, Temperature &amp; RR"],
                ["GET/PATCH", "/api/v1/lab/orders", "LAB_TECH / DOCTOR", "Sample workflow &amp; verified result entry with CRITICAL flags"],
                ["POST", "/api/v1/pharmacy/prescriptions/:id/dispense", "PHARMACIST", "Atomic Rx fulfillment &amp; Medicine.stockQty deduction"],
                ["GET/POST", "/api/v1/billing/invoices", "BILLING / ADMIN", "Itemized invoice generation in integer paise"],
                ["POST", "/api/v1/billing/invoices/:id/pay", "BILLING / PATIENT", "Record UPI/Card/Cash/Online payment &amp; update status"],
                ["GET/PATCH", "/api/v1/billing/claims", "BILLING / ADMIN", "TPA insurance claim tracking and approval workflow"],
                ["GET", "/api/v1/admin/audit-logs", "ADMIN", "Paginated security &amp; clinical mutation audit trail"],
            ],
            [72, 196, 86, 116],
            styles,
            vpad=3.2,
        )
    )
    story.append(PageBreak())

    # Section 09: MongoDB Atlas Setup, Security & Testing
    story.append(Paragraph("09 | MongoDB Atlas Setup, Security &amp; Verification", styles["h1"]))
    story.append(Paragraph("MongoDB Atlas Cloud Configuration Steps", styles["h2"]))
    story.append(Paragraph("1. Create a cluster on <b>cloud.mongodb.com</b> (M0 Free Tier or M10 Production Replica Set).", styles["bullet"]))
    story.append(Paragraph("2. Configure Database Access user with readWrite role on <b>hospital_management</b> and Network Access IP allowlist.", styles["bullet"]))
    story.append(Paragraph("3. Copy the SRV URI into <b>D:\\hospital management\\.env</b> as <b>MONGODB_URI=mongodb+srv://...</b>.", styles["bullet"]))
    story.append(Paragraph("4. Run <b>npm run seed</b> to populate departments, 8 role users, doctors, patients, beds, labs, medicines &amp; invoices.", styles["bullet"]))

    story.append(Paragraph("Security &amp; Compliance Controls", styles["h2"]))
    story.append(Paragraph("• Passwords hashed via bcryptjs; JWT bearer authentication with configurable expiry; Helmet HTTP security headers; CORS origin restriction; Express rate limiting (300-500 req / 15 min window); Zod boundary input validation; immutable AuditLog trail.", styles["body"]))

    story.append(Paragraph("Automated Verification &amp; Quickstart Commands", styles["h2"]))
    story.append(
        Paragraph(
            "cd \"D:\\hospital management\"<br/>"
            "npm install<br/>"
            "npm run lint      # TypeScript typecheck across API and Web<br/>"
            "npm test          # Automated RBAC &amp; ACID transaction integration tests<br/>"
            "npm run build     # Production compile for Express API &amp; Vite React bundle<br/>"
            "npm run dev       # Launch API (:5000) and Web (:5173) concurrently",
            styles["code"],
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        Paragraph(
            "<b>Default Demo Credentials:</b> Password <font face='Courier'>Hospital@123</font> for "
            "<font face='Courier'>admin@medcorehms.com</font>, <font face='Courier'>doctor@medcorehms.com</font>, "
            "<font face='Courier'>reception@medcorehms.com</font>, <font face='Courier'>nurse@medcorehms.com</font>, "
            "<font face='Courier'>lab@medcorehms.com</font>, <font face='Courier'>pharmacy@medcorehms.com</font>, "
            "<font face='Courier'>billing@medcorehms.com</font>, and <font face='Courier'>patient@medcorehms.com</font>.",
            styles["body"],
        )
    )

    doc.build(story, onFirstPage=draw_header_footer, onLaterPages=draw_header_footer)
    print(f"[PDF] Generated: {OUTPUT_PATH}")


if __name__ == "__main__":
    generate_pdf()
