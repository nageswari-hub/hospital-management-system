import type mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit(params: {
  actorId?: string | mongoose.Types.ObjectId;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  try {
    await AuditLog.create(params);
  } catch (err) {
    console.error('[AuditLog] Failed to record audit entry:', (err as Error).message);
  }
}
