import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { seedAllData } from '../seed/seedData.js';

let server: http.Server;
let baseUrl = '';

async function apiFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

test.before(async () => {
  await connectDatabase();
  await seedAllData();
  const app = createApp();
  server = app.listen(0);
  const address = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
});

test.after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await disconnectDatabase();
});

test('Health endpoint reports connected MongoDB status', async () => {
  const { status, body } = await apiFetch('/health');
  assert.equal(status, 200);
  assert.equal(body.data.service, 'MedCore HMS API');
  assert.equal(body.data.database.readyState, 'connected');
});

test('Demo login and RBAC protect admin routes from Patient role', async () => {
  const patientLogin = await apiFetch('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'PATIENT' }),
  });
  assert.equal(patientLogin.status, 200);
  const patientToken = patientLogin.body.data.token;

  const forbidden = await apiFetch('/admin/audit-logs', {
    headers: { Authorization: `Bearer ${patientToken}` },
  });
  assert.equal(forbidden.status, 403);

  const adminLogin = await apiFetch('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'ADMIN' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.body.data.token;

  const overview = await apiFetch('/dashboard/overview', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(overview.status, 200);
  assert.ok(overview.body.data.kpis.totalPatients >= 6);
  assert.ok(overview.body.data.kpis.totalBeds >= 12);
});

test('Pharmacy dispense transaction atomically decrements medicine stock', async () => {
  const pharmLogin = await apiFetch('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'PHARMACIST' }),
  });
  const token = pharmLogin.body.data.token;

  const rxList = await apiFetch('/pharmacy/prescriptions?status=PENDING', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(rxList.status, 200);
  assert.ok(rxList.body.data.length > 0);
  const rx = rxList.body.data[0];

  const medsBefore = await apiFetch('/pharmacy/medicines', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const firstMedBefore = medsBefore.body.data.find(
    (m: { _id: string }) => m._id === rx.items[0].medicineId
  );

  const dispense = await apiFetch(`/pharmacy/prescriptions/${rx._id}/dispense`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(dispense.status, 200);
  assert.equal(dispense.body.data.status, 'DISPENSED');

  const medsAfter = await apiFetch('/pharmacy/medicines', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const firstMedAfter = medsAfter.body.data.find(
    (m: { _id: string }) => m._id === rx.items[0].medicineId
  );
  assert.equal(firstMedAfter.stockQty, firstMedBefore.stockQty - rx.items[0].quantity);
});
