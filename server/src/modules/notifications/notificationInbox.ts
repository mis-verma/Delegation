import { db } from '../../config/db.js';
import { notifications } from '../../db/schema/core.js';
import { checklistInstances } from '../../db/schema/index.js';
import { eq, and, count, desc, inArray, lt, notInArray, or, sql } from 'drizzle-orm';
import { closedFromPastDayExpr, missedInstanceIds } from '../checklistInstances/checklistMissedRun.js';
import { AppError } from '../../utils/AppError.js';
import { FILLABLE_NOTICE_TYPES } from './notificationCore.js';
import { TODO_NOTICE_TYPES } from '../todos/todoPrivacy.js';

const withoutTodos = (hide?: boolean) => (hide ? notInArray(notifications.type, [...TODO_NOTICE_TYPES]) : undefined);

const stillFillableFor = (role?: string) => (role === 'ADMIN' || role === 'PC')
  ? undefined
  : sql`NOT (${notifications.type} IN (${sql.join(FILLABLE_NOTICE_TYPES.map((t) => sql`${t}`), sql`, `)}) AND IFNULL(${notifications.checklistInstanceId} IN (SELECT ${checklistInstances.id} FROM ${checklistInstances} WHERE ${closedFromPastDayExpr}), 0))`;

export const unreadCountForUser = async (userId: string, role?: string, hideTodos?: boolean): Promise<number> => {
  const [row] = await db
    .select({ unread: count() })
    .from(notifications)
    .where(and(eq(notifications.recipientId, userId), eq(notifications.isRead, false), stillFillableFor(role), withoutTodos(hideTodos)));
  return row?.unread ?? 0;
};

export type InboxPage = { before?: { at: Date; id: string }; unreadOnly?: boolean; limit?: number; hideTodos?: boolean };

const DEFAULT_LIMIT = 50;

const olderThan = (before: InboxPage['before']) =>
  before && or(lt(notifications.createdAt, before.at), and(eq(notifications.createdAt, before.at), lt(notifications.id, before.id)));

export const listForUser = async (userId: string, role?: string, page: InboxPage = {}) => {
  const rows = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.recipientId, userId), stillFillableFor(role), withoutTodos(page.hideTodos), olderThan(page.before), page.unreadOnly ? eq(notifications.isRead, false) : undefined))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(page.limit ?? DEFAULT_LIMIT);
  const missed = await missedInstanceIds(rows.map((r) => r.checklistInstanceId).filter((id): id is string => !!id));
  return rows.map((r) => ({ ...r, checklistMissed: !!r.checklistInstanceId && missed.has(r.checklistInstanceId) }));
}

export const markRead = async (id: string, userId: string) => {
  const [existing] = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.id, id), eq(notifications.recipientId, userId)))
    .limit(1);
  if (!existing) throw AppError.notFound('Notification not found');

  await db
    .update(notifications)
    .set({ isRead: true, updatedAt: new Date() })
    .where(eq(notifications.id, id));

  const [updated] = await db.select().from(notifications).where(eq(notifications.id, id)).limit(1);
  return updated;
}

export const markUnread = async (userId: string, ids: string[]) => {
  if (!ids.length) return;
  await db
    .update(notifications)
    .set({ isRead: false, updatedAt: new Date() })
    .where(and(eq(notifications.recipientId, userId), inArray(notifications.id, ids)));
}

export const markAllRead = async (userId: string) => {
  await db
    .update(notifications)
    .set({ isRead: true, updatedAt: new Date() })
    .where(and(eq(notifications.recipientId, userId), eq(notifications.isRead, false)));
}
