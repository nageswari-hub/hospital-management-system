# Testing Guide

## Test tooling

The API test suite uses:

- Node.js built-in `node:test` runner and `node:assert/strict` assertions.
- `tsx` to execute TypeScript test files without a separate test compilation step.
- `mongodb-memory-server` for API integration tests that need an isolated MongoDB-compatible test database.

Test files live in `apps/api/src/tests/` and use the `*.test.ts` suffix.

## Test commands

Run these commands from the repository root after `npm ci`:

| Command | Scope |
|---|---|
| `npm test` | Entire API test suite |
| `npm --workspace=apps/api run test:unit` | Billing metrics, patient portal metrics and production configuration |
| `npm --workspace=apps/api run test:integration` | API workflow and HTTP security integration tests |
| `npm run lint` | TypeScript type-checking for API and web workspaces |
| `npm run build` | API compilation and web production build |
| `npm audit --audit-level=high` | npm dependency audit at high severity and above |

## Current test coverage

| Test file | Coverage focus |
|---|---|
| `apps/api/src/tests/billingMetrics.test.ts` | Invoice totals, claim/invoice state transitions, billing summaries, analytics and transaction filtering |
| `apps/api/src/tests/patientPortalMetrics.test.ts` | Patient portal KPIs, medical timeline, queue position, profile completion, photo validation, appointment slots and lab summaries |
| `apps/api/src/tests/productionConfig.test.ts` | Production JWT/configuration guardrails and disabled demo seeding |
| `apps/api/src/tests/httpSecurity.test.ts` | Helmet headers, normalized 404 response and configured CORS origin |
| `apps/api/src/tests/api.test.ts` | Health endpoint, role-based access, pharmacy dispensing, invoice idempotency and demo-auth restrictions |
| `apps/api/src/tests/appRoot.test.ts` | Root API status response and basic response contract |

## Writing a test

1. Add a file named `<feature>.test.ts` under `apps/api/src/tests/`.
2. Import `test` from `node:test` and assertions from `node:assert/strict`.
3. Prefer isolated pure-function tests for business rules.
4. For HTTP tests, start the Express app on an ephemeral port (`listen(0)`) and close it in `test.after`.
5. For database integration tests, isolate state and clean up connections in teardown hooks.
6. Do not use real patient data, production databases, or production credentials in tests.
7. Run the narrow test first, then `npm test`, `npm run lint`, and `npm run build`.

Example:

```ts
import test from 'node:test';
import assert from 'node:assert/strict';

test('example rule returns the expected result', () => {
  const actual = 2 + 2;
  assert.equal(actual, 4);
});
```

## Integration-test environment

The API integration suite configures the test environment in its setup hooks. Keep test-only database fallback and demo authentication isolated to the test process. Never copy test settings into production `.env` files.

If `mongodb-memory-server` cannot start, check the host's binary download/network restrictions and operating-system compatibility. Do not silently skip database integration tests in CI; investigate the failure and preserve the failing log.

## CI

`.github/workflows/ci.yml` runs dependency installation, type checks, the API test suite, production builds, and the npm audit on pushes and pull requests. A green typecheck alone does not mean the runtime tests or dependency audit passed.
