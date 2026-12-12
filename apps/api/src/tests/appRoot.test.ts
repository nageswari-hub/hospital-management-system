import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../app.js';

let server: http.Server;
let baseUrl = '';

test.before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test('API root returns service name, health documentation path and running status', async () => {
  const response = await fetch(`${baseUrl}/`);
  const body = await response.json() as {
    name?: string;
    docs?: string;
    status?: string;
  };

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type')?.includes('application/json'), true);
  assert.deepEqual(body, {
    name: 'MedCore HMS API',
    docs: '/api/v1/health',
    status: 'running',
  });
});
