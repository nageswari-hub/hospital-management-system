import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const nodeEnv = process.env.NODE_ENV ?? 'development';

export const env = {
  nodeEnv,
  port: Number(process.env.PORT ?? 5000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI ?? '',
  allowInMemoryFallback: (
    process.env.ALLOW_IN_MEMORY_FALLBACK ?? (nodeEnv === 'production' ? 'false' : 'true')
  ).toLowerCase() === 'true',
  enableDemoLogin: (
    process.env.ENABLE_DEMO_LOGIN ?? (nodeEnv !== 'production' ? 'true' : 'false')
  ).toLowerCase() === 'true',
  enableDemoSeed: (
    process.env.ENABLE_DEMO_SEED ?? (nodeEnv !== 'production' ? 'true' : 'false')
  ).toLowerCase() === 'true',
  jwtSecret: process.env.JWT_SECRET ?? 'medcore-hms-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 900_000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX_REQUESTS ?? 500),
};

export function assertSafeProductionConfig(): void {
  if (env.nodeEnv !== 'production') return;

  if (
    env.jwtSecret === 'medcore-hms-dev-secret-change-in-prod' ||
    env.jwtSecret.length < 32
  ) {
    throw new Error('Production requires a unique JWT_SECRET of at least 32 characters.');
  }
  if (env.allowInMemoryFallback) {
    throw new Error('ALLOW_IN_MEMORY_FALLBACK must be false in production.');
  }
  if (env.enableDemoLogin) {
    throw new Error('ENABLE_DEMO_LOGIN must be false in production.');
  }
  if (env.enableDemoSeed) {
    throw new Error('ENABLE_DEMO_SEED must be false in production.');
  }
}
