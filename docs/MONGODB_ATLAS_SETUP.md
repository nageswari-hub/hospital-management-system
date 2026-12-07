# MongoDB Atlas Cloud Setup Guide — MedCore HMS

## 1. Create a MongoDB Atlas Cluster
1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com).
2. Create a Project (e.g., `MedCore-HMS`) and deploy a Cluster (`M0 Free` for development or `M10+ Replica Set` for production).
3. Under **Database Access**, create a database user (e.g., `hms_admin`) with `readWrite` permissions on the `hospital_management` database.
4. Under **Network Access**, add your server IP or `0.0.0.0/0` (for temporary testing only; restrict to VPC peering / static IPs in production).

## 2. Configure `.env`
Copy `.env.example` to `.env` in `D:\hospital management\.env` and paste your SRV connection string:

```env
MONGODB_URI=mongodb+srv://<db_username>:<db_password>@cluster0.xxxxxx.mongodb.net/hospital_management?retryWrites=true&w=majority&appName=MedCoreHMS
ALLOW_IN_MEMORY_FALLBACK=false
```

> **Note:** When `MONGODB_URI` is left with `<db_username>` placeholder or unreachable and `ALLOW_IN_MEMORY_FALLBACK=true`, the API automatically starts an Atlas-compatible `MongoMemoryReplSet` so you can test multi-document ACID transactions locally without network dependencies.

## 3. Seed & Run
```bash
npm install
npm run seed
npm run dev
```

## 4. Collections & Indexes Created Automatically by Mongoose
- `users` (unique `email`, compound `{ role, status }`)
- `departments` (unique `code`)
- `doctors` (unique `userId`, `employeeNo`, `{ departmentId, available }`)
- `patients` (unique `mrn`, text index on `fullName`, `phone`, `careStatus`)
- `appointments` (unique `tokenNumber`, `{ doctorId, scheduledAt, status }`, `{ patientId, scheduledAt }`)
- `consultations` (unique `appointmentId`, `{ patientId, createdAt }`)
- `wardbeds` (unique `bedCode`, `{ wardType, status }`)
- `vitalrecords` (`{ patientId, createdAt }`)
- `laborders` (unique `orderCode`, `{ sampleStatus, priority, createdAt }`)
- `medicines` (unique `sku`, `{ stockQty, expiryDate }`)
- `prescriptions` (unique `rxNumber`, `{ status, createdAt }`)
- `invoices` (unique `invoiceNumber`, `{ patientId, createdAt }`, `{ status, createdAt }`)
- `insuranceclaims` (unique `claimNumber`, `{ status, createdAt }`)
- `auditlogs` (`{ createdAt }`, `{ entityType, createdAt }`)
