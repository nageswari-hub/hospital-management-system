import mongoose from 'mongoose';
import { env } from './env.js';

export type DbConnectionMode = 'atlas' | 'local' | 'in-memory';

let activeMode: DbConnectionMode = 'atlas';
let memoryServer: { stop: () => Promise<boolean> } | null = null;

function isPlaceholderUri(uri: string): boolean {
  return (
    !uri ||
    uri.includes('<db_username>') ||
    uri.includes('<db_password>') ||
    uri.includes('<cluster')
  );
}

export function getDbStatus() {
  const stateMap: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    mode: activeMode,
    readyState: stateMap[mongoose.connection.readyState] ?? 'unknown',
    host: mongoose.connection.host || null,
    database: mongoose.connection.name || null,
    atlasConfigured: !isPlaceholderUri(env.mongodbUri) && env.mongodbUri.startsWith('mongodb+srv://'),
  };
}

export async function connectDatabase(): Promise<DbConnectionMode> {
  mongoose.set('strictQuery', true);

  const hasValidUri = !isPlaceholderUri(env.mongodbUri);

  if (hasValidUri) {
    try {
      await mongoose.connect(env.mongodbUri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 20,
      });
      activeMode = env.mongodbUri.startsWith('mongodb+srv://') ? 'atlas' : 'local';
      console.log(`[DB] Connected to MongoDB (${activeMode}) -> ${mongoose.connection.host}/${mongoose.connection.name}`);
      return activeMode;
    } catch (err) {
      console.error('[DB] Failed to connect to configured MONGODB_URI:', (err as Error).message);
      if (!env.allowInMemoryFallback) {
        throw err;
      }
      console.warn('[DB] Falling back to in-memory MongoDB server for local development...');
    }
  } else if (!env.allowInMemoryFallback) {
    throw new Error('MONGODB_URI is not configured and ALLOW_IN_MEMORY_FALLBACK is false.');
  }

  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  memoryServer = replSet;
  const memUri = replSet.getUri('hospital_management');
  await mongoose.connect(memUri);
  activeMode = 'in-memory';
  console.log('[DB] Connected to in-memory MongoDB ReplicaSet (Atlas-compatible transactions enabled)');
  return activeMode;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
