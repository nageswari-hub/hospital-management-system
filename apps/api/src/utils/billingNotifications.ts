import { BillingNotification, type BillingNotificationType } from '../models/BillingNotification.js';

export interface CreateNotificationInput {
  eventKey: string;
  type: BillingNotificationType;
  category: 'INVOICE' | 'PAYMENT' | 'REFUND' | 'CLAIM' | 'REMINDER';
  title: string;
  message: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  invoiceNumber?: string;
  claimNumber?: string;
}

export function getNotificationChannelStatus() {
  return {
    inApp: 'DELIVERED' as const,
    email: process.env.SMTP_HOST ? ('SENT' as const) : ('NOT_CONFIGURED' as const),
    sms: process.env.SMS_API_KEY ? ('SENT' as const) : ('NOT_CONFIGURED' as const),
  };
}

export async function createBillingNotification(input: CreateNotificationInput) {
  const existing = await BillingNotification.findOne({ eventKey: input.eventKey }).lean();
  if (existing) return existing;

  return BillingNotification.create({
    ...input,
    priority: input.priority ?? 'MEDIUM',
    channelStatus: getNotificationChannelStatus(),
  });
}

export function filterAndPaginateNotifications<
  T extends { title: string; message: string; category: string; read: boolean; archived?: boolean }
>(
  items: T[],
  opts: { search?: string; category?: string; read?: string; page?: number; limit?: number }
) {
  const q = opts.search?.trim().toLowerCase() ?? '';
  const filtered = items.filter((n) => {
    if (n.archived) return false;
    if (opts.category && opts.category !== 'ALL' && n.category !== opts.category) return false;
    if (opts.read === 'READ' && !n.read) return false;
    if (opts.read === 'UNREAD' && n.read) return false;
    if (q && !`${n.title} ${n.message} ${n.category}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const limit = Math.min(50, Math.max(1, opts.limit ?? 10));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, opts.page ?? 1));
  const start = (page - 1) * limit;

  return {
    items: filtered.slice(start, start + limit),
    total,
    unreadCount: items.filter((n) => !n.archived && !n.read).length,
    page,
    limit,
    totalPages,
  };
}
