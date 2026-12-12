import test from 'node:test';
import assert from 'node:assert/strict';
import { env, assertSafeProductionConfig } from '../config/env.js';

test('production configuration rejects the development JWT secret', () => {
  const previous = {
    nodeEnv: env.nodeEnv,
    jwtSecret: env.jwtSecret,
    allowInMemoryFallback: env.allowInMemoryFallback,
    enableDemoLogin: env.enableDemoLogin,
    enableDemoSeed: env.enableDemoSeed,
  };
  try {
    env.nodeEnv = 'production';
    env.jwtSecret = 'medcore-hms-dev-secret-change-in-prod';
    env.allowInMemoryFallback = false;
    env.enableDemoLogin = false;
    env.enableDemoSeed = false;
    assert.throws(() => assertSafeProductionConfig(), /unique JWT_SECRET/);
  } finally {
    Object.assign(env, previous);
  }
});

test('production configuration rejects in-memory database fallback', () => {
  const previous = {
    nodeEnv: env.nodeEnv,
    jwtSecret: env.jwtSecret,
    allowInMemoryFallback: env.allowInMemoryFallback,
    enableDemoLogin: env.enableDemoLogin,
    enableDemoSeed: env.enableDemoSeed,
  };
  try {
    env.nodeEnv = 'production';
    env.jwtSecret = 'secure-production-secret-with-at-least-32-characters';
    env.allowInMemoryFallback = true;
    env.enableDemoLogin = false;
    env.enableDemoSeed = false;
    assert.throws(() => assertSafeProductionConfig(), /ALLOW_IN_MEMORY_FALLBACK/);
  } finally {
    Object.assign(env, previous);
  }
});

test('production configuration rejects demo login and demo seeding', () => {
  const previous = {
    nodeEnv: env.nodeEnv,
    jwtSecret: env.jwtSecret,
    allowInMemoryFallback: env.allowInMemoryFallback,
    enableDemoLogin: env.enableDemoLogin,
    enableDemoSeed: env.enableDemoSeed,
  };
  try {
    env.nodeEnv = 'production';
    env.jwtSecret = 'secure-production-secret-with-at-least-32-characters';
    env.allowInMemoryFallback = false;
    env.enableDemoLogin = true;
    env.enableDemoSeed = false;
    assert.throws(() => assertSafeProductionConfig(), /ENABLE_DEMO_LOGIN/);

    env.enableDemoLogin = false;
    env.enableDemoSeed = true;
    assert.throws(() => assertSafeProductionConfig(), /ENABLE_DEMO_SEED/);
  } finally {
    Object.assign(env, previous);
  }
});

test('production configuration accepts secure settings and rejects demo seeding', async () => {
  const previous = {
    nodeEnv: env.nodeEnv,
    jwtSecret: env.jwtSecret,
    allowInMemoryFallback: env.allowInMemoryFallback,
    enableDemoLogin: env.enableDemoLogin,
    enableDemoSeed: env.enableDemoSeed,
  };
  try {
    env.nodeEnv = 'production';
    env.jwtSecret = 'secure-production-secret-with-at-least-32-characters';
    env.allowInMemoryFallback = false;
    env.enableDemoLogin = false;
    env.enableDemoSeed = false;
    assert.doesNotThrow(() => assertSafeProductionConfig());
    const { seedAllData } = await import('../seed/seedData.js');
    await assert.rejects(() => seedAllData(), /Demo data seeding is disabled/);
  } finally {
    Object.assign(env, previous);
  }
});
