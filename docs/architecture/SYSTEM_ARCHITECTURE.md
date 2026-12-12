# MedCore HMS Architecture

## System context

```mermaid
flowchart LR
    U[Hospital staff / Patient] --> W[React 19 + TypeScript Web App]
    W -->|HTTPS JSON / Bearer JWT| A[Express API]
    A --> H[Helmet / CORS / Rate Limit / JSON Parser]
    H --> R[Versioned API Router /api/v1]
    R --> AU[Authentication + RBAC]
    R --> S[Domain Routes]
    S --> M[Mongoose Models]
    S --> X[Domain Utilities / Audit / Invoice Services]
    M --> DB[(MongoDB)]
    X --> DB
```

## Runtime layers

- **Web:** React 19, TypeScript, Vite, Tailwind CSS v4 and React Router.
- **API:** Node.js, Express, Zod request validation, JWT authentication, role checks and centralized error handling.
- **Persistence:** MongoDB through Mongoose models.
- **Domain modules:** authentication, patients, appointments, clinical consultations, wards/vitals, laboratory, pharmacy, billing and administration.
- **Cross-cutting concerns:** Helmet security headers, CORS allow-list, request-size limit, rate limiting, Morgan request logging, audit events and PDF/report utilities.

## Request lifecycle

```mermaid
sequenceDiagram
    participant Browser
    participant API as Express API
    participant Auth as JWT / RBAC
    participant Route as Domain Route
    participant DB as MongoDB
    Browser->>API: HTTP request
    API->>API: Helmet, CORS, rate limit, JSON parsing
    API->>Auth: Protected route check
    Auth-->>API: Authenticated identity + role
    API->>Route: Validate input (Zod)
    Route->>DB: Query / update through Mongoose
    DB-->>Route: Domain result
    Route-->>Browser: JSON response
```

## Security boundaries

- Browser clients must not receive database credentials or JWT signing secrets.
- Protected API routes enforce identity and role authorization on the server.
- Patient-facing routes must scope reads and writes to the authenticated patient identity.
- Mutations that affect clinical, inventory, or financial records should emit audit events.
- Production deployments must use TLS, a strong secret, a restricted MongoDB user, backups, and a production CORS allow-list.

## Source of truth

The implementation is in `apps/web/src` and `apps/api/src`. This diagram describes the current repository structure at a high level; it is not a deployment topology or a guarantee that all production controls are enabled.
