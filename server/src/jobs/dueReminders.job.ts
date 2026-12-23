import { scheduleJob } from '../utils/jobTracker.js';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { users, tickets, tasks, todos, taskAdditionalAssignees, taskDepartmentApprovals, checklistInstances, checklistInstanceAssignees, checklistInstanceItems, checklistDefinitions, checklistDefinitionAssignees, notifications } from '../db/schema/index.js';
import { exhibitionStartingOn } from '../modules/scores/workingDayRules.js';
import { forEachLimit } from '../utils/forEachLimit.js';
import { notificationService } from '../modules/notifications/notification.service.js';
import { settingsService } from '../modules/settings/settings.service.js';
import { deadlineExpr, localNowExpr, parentNotDeletedExpr } from '../modules/checklistInstances/checklistInstance.service.js';
import { unfinishedRunSql } from '../modules/checklistInstances/checklistMissedRun.js';
import { sendPendingNotices } from '../modules/checklistInstances/pendingNotice.service.js';
import { formatClock } from '../modules/checklistDefinitions/lateWindow.js';
import { utcSql } from '../modules/checklistInstances/checklistReportRange.js';
import { clockParts } from "../utils/clock.js"
import { activeDepartmentHeadIds } from '../modules/tickets/ticketApproval.js';
import { AWAITING_CLAIM } from '../modules/tickets/ticketShared.js';
import { leaveUserIdsOn } from '../modules/leave/leaveLookup.js';
import { orgLocalDate } from '../modules/checklistInstances/checklistReportRange.js';
import { groupInto, groupValues } from '../utils/groupBy.js';

const BATCH = 300;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const DUE_SOON_MINUTES = 60;
const CHECKLIST_DUE_SOON_MINUTES = 30;
const OVERDUE_LOOKBACK_MS = 24 * 60 * MINUTE_MS;

const orgClock = (date: Date) => {
  const local = new Date(date.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * MINUTE_MS);
  const h = local.getUTCHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(local.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

const minutesUntil = (date: Date, now: Date) => Math.max(1, Math.round((date.getTime() - now.getTime()) / MINUTE_MS));

const safely = async (label: string, work: () => Promise<unknown>, failures: Error[]) => {
  try {
    await work();
  } catch (err) {
    console.error(`Due reminders (${label}) failed:`, err);
    failures.push(new Error(`${label}: ${err instanceof Error ? err.message : String(err)}`));
  }
};

const ticketsDueSoon = async (now: Date) => {
  const rows = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), eq(tickets.awaitingHeadApproval, false), isNull(tickets.dueSoonNotifiedAt), isNotNull(tickets.tatDueAt),
    notInArray(tickets.status, ['CLOSED', 'PENDING_APPROVAL']),
    gt(tickets.tatDueAt, now),
    lte(tickets.tatDueAt, new Date(now.getTime() + DUE_SOON_MINUTES * MINUTE_MS)),
  )).orderBy(asc(tickets.tatDueAt)).limit(BATCH);
  const done = await sendEach(rows, (t) => notificationService.notifyTicketDueSoon({
    _id: t.id, title: t.title, assigneeId: t.assigneeId, departmentId: t.departmentId,
    minutesLeft: minutesUntil(t.tatDueAt!, now), dueAt: orgClock(t.tatDueAt!),
  }));
  if (done.length) await db.update(tickets).set({ dueSoonNotifiedAt: now }).where(inArray(tickets.id, done));
};

const sendEach = async <T extends { id: string }>(rows: T[], send: (row: T) => Promise<unknown>): Promise<string[]> => {
  const sent: string[] = [];
  for (const row of rows) {
    try {
      await send(row);
      sent.push(row.id);
    } catch (err) {
      console.error(`due reminders: could not notify ${row.id}, will retry`, err);
    }
  }
  return sent;
};

const ticketsOverdue = async (now: Date) => {
  const rows = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), eq(tickets.awaitingHeadApproval, false), isNull(tickets.overdueNotifiedAt), eq(tickets.isOverdue, true),
    notInArray(tickets.status, ['CLOSED', 'PENDING_APPROVAL']),
    gt(tickets.tatDueAt, new Date(now.getTime() - OVERDUE_LOOKBACK_MS)),
  )).orderBy(asc(tickets.tatDueAt)).limit(BATCH);
  const done = await sendEach(rows, (t) => notificationService.notifyTicketOverdue({ _id: t.id, title: t.title, assigneeId: t.assigneeId, departmentId: t.departmentId }));
  if (done.length) await db.update(tickets).set({ overdueNotifiedAt: now }).where(inArray(tickets.id, done));
};

const assigneesOfTasks = async (taskIds: string[], primary: Map<string, string | null>) => {
  const extra = taskIds.length
    ? await db.select({ taskId: taskAdditionalAssignees.taskId, userId: taskAdditionalAssignees.userId }).from(taskAdditionalAssignees).where(inArray(taskAdditionalAssignees.taskId, taskIds))
    : [];
  const byTask = new Map(taskIds.map((id) => [id, [primary.get(id)].filter((u): u is string => !!u)]));
  return groupInto(byTask, extra, (row) => row.taskId, (row) => row.userId);
};

const tasksDueSoon = async (now: Date) => {
  const rows = await db.select().from(tasks).where(and(
    isNull(tasks.deletedAt), eq(tasks.awaitingHeadApproval, false), isNull(tasks.reminderMinutesBefore), isNull(tasks.reminderSentAt), isNotNull(tasks.dueDate),
    notInArray(tasks.status, ['done', 'draft', 'pending_approval']),
    gt(tasks.dueDate, now),
    lte(tasks.dueDate, new Date(now.getTime() + DUE_SOON_MINUTES * MINUTE_MS)),
  )).orderBy(asc(tasks.dueDate)).limit(BATCH);
  if (!rows.length) return;
  const people = await assigneesOfTasks(rows.map((t) => t.id), new Map(rows.map((t) => [t.id, t.assigneeId])));
  const done = await sendEach(rows, (t) => notificationService.notifyTaskDueSoon({ _id: t.id, title: t.title, assigneeIds: people.get(t.id) ?? [], minutesLeft: minutesUntil(t.dueDate!, now), dueAt: orgClock(t.dueDate!) }));
  if (done.length) await db.update(tasks).set({ reminderSentAt: now }).where(inArray(tasks.id, done));
};

const tasksOverdue = async (now: Date) => {
  const rows = await db.select().from(tasks).where(and(
    isNull(tasks.deletedAt), eq(tasks.awaitingHeadApproval, false), isNull(tasks.overdueNotifiedAt), isNotNull(tasks.dueDate),
    notInArray(tasks.status, ['done', 'draft', 'pending_approval']),
    lte(tasks.dueDate, now),
    gt(tasks.dueDate, new Date(now.getTime() - OVERDUE_LOOKBACK_MS)),
  )).orderBy(asc(tasks.dueDate)).limit(BATCH);
  if (!rows.length) return;
  const people = await assigneesOfTasks(rows.map((t) => t.id), new Map(rows.map((t) => [t.id, t.assigneeId])));
  const done = await sendEach(rows, (t) => notificationService.notifyTaskOverdue({ _id: t.id, title: t.title, assigneeIds: people.get(t.id) ?? [], creatorId: t.userId }));
  if (done.length) await db.update(tasks).set({ overdueNotifiedAt: now }).where(inArray(tasks.id, done));
};

const todosDueSoon = async (now: Date) => {
  const rows = await db.select().from(todos).where(and(
    eq(todos.completed, false), isNull(todos.dueSoonNotifiedAt), isNotNull(todos.dueDate),
    gt(todos.dueDate, now),
    lte(todos.dueDate, new Date(now.getTime() + DUE_SOON_MINUTES * MINUTE_MS)),
  )).orderBy(asc(todos.dueDate)).limit(BATCH);
  if (!rows.length) return;
  const done = await sendEach(rows, (t) => notificationService.notifyTodoDueSoon({ id: t.id, userId: t.userId, text: t.text, minutesLeft: minutesUntil(t.dueDate!, now), dueAt: orgClock(t.dueDate!) }));
  if (done.length) await db.update(todos).set({ dueSoonNotifiedAt: now }).where(inArray(todos.id, done));
};

const todosOverdue = async (now: Date) => {
  const rows = await db.select().from(todos).where(and(
    eq(todos.completed, false), isNull(todos.overdueNotifiedAt), isNotNull(todos.dueDate),
    lte(todos.dueDate, now),
    gt(todos.dueDate, new Date(now.getTime() - OVERDUE_LOOKBACK_MS)),
  )).orderBy(asc(todos.dueDate)).limit(BATCH);
  if (!rows.length) return;
  const done = await sendEach(rows, (t) => notificationService.notifyTodoOverdue({ id: t.id, userId: t.userId, text: t.text }));
  if (done.length) await db.update(todos).set({ overdueNotifiedAt: now }).where(inArray(todos.id, done));
};

const assigneesOfRuns = async (ids: string[]) => {
  const links = ids.length ? await db.select().from(checklistInstanceAssignees).where(inArray(checklistInstanceAssignees.instanceId, ids)) : [];
  return groupValues(links, (l) => l.instanceId, (l) => l.userId);
};

const runDeadlineAt = (r: typeof checklistInstances.$inferSelect) => {
  const [h, m] = clockParts((r.cutoffTime as string));
  const overnight = !!r.opensTime && (r.cutoffTime as string) < r.opensTime;
  return r.periodStart.getTime() + ((overnight ? 24 * 60 : 0) + h * 60 + m) * MINUTE_MS - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * MINUTE_MS;
};

const checklistsDueSoon = async (now: Date) => {
  const rows = await db.select().from(checklistInstances).where(and(
    isNull(checklistInstances.dueSoonNotifiedAt), isNotNull(checklistInstances.cutoffTime), parentNotDeletedExpr, unfinishedRunSql,
    ne(checklistInstances.recurrence, 'ONE_TIME'),
    sql`${deadlineExpr} > ${localNowExpr}`,
    sql`${deadlineExpr} <= DATE_ADD(${localNowExpr}, INTERVAL ${CHECKLIST_DUE_SOON_MINUTES} MINUTE)`,
    sql`${checklistInstances.periodStart} <= DATE(${localNowExpr})`,
    sql`${checklistInstances.periodStart} >= DATE_SUB(DATE(${localNowExpr}), INTERVAL 400 DAY)`,
  )).limit(BATCH);
  if (!rows.length) return;
  const people = await assigneesOfRuns(rows.map((r) => r.id));
  await forEachLimit(rows, NOTIFY_PARALLEL, (r) => notificationService.notifyChecklistDueSoon({
    _id: r.id, title: r.title, assigneeIds: people.get(r.id) ?? [],
    minutesLeft: minutesUntil(new Date(runDeadlineAt(r)), now), closesAt: formatClock(r.cutoffTime as string),
  }));
  await db.update(checklistInstances).set({ dueSoonNotifiedAt: now }).where(inArray(checklistInstances.id, rows.map((r) => r.id)));
};

const checklistsOpened = async (now: Date) => {
  const opensAtSql = sql`TIMESTAMP(DATE(${checklistInstances.periodStart}), CONCAT(${checklistInstances.opensTime}, ':00'))`;
  const rows = await db.select().from(checklistInstances).where(and(
    isNull(checklistInstances.openedNotifiedAt), isNotNull(checklistInstances.opensTime), parentNotDeletedExpr, unfinishedRunSql,
    ne(checklistInstances.recurrence, 'ONE_TIME'),
    sql`${opensAtSql} <= ${localNowExpr}`,
    sql`${opensAtSql} > DATE_SUB(${localNowExpr}, INTERVAL 2 HOUR)`,
    sql`${deadlineExpr} > ${localNowExpr}`,
  )).limit(BATCH);
  if (!rows.length) return;
  const people = await assigneesOfRuns(rows.map((r) => r.id));
  await forEachLimit(rows, NOTIFY_PARALLEL, (r) => notificationService.notifyChecklistOpened({ _id: r.id, title: r.title, assigneeIds: people.get(r.id) ?? [], closesAt: r.cutoffTime ? formatClock(r.cutoffTime) : null }));
  await db.update(checklistInstances).set({ openedNotifiedAt: now }).where(inArray(checklistInstances.id, rows.map((r) => r.id)));
};

/** Hours before midnight when an exhibition run gets a "closes tonight" reminder: on the last day, or every day when it resets daily. */
const EXHIBITION_CLOSING_HOURS = 6;
/** Local hour from which the day-before heads-up for an exhibition goes out. */
const EXHIBITION_HEADS_UP_HOUR = 17;
const EXHIBITION_HEADS_UP_TYPE = 'CHECKLIST_EXHIBITION_TOMORROW';

// An exhibition run has no closing time of its own (it is open to the end of its last day), so the timed
// "due soon" reminder never fires for it. This one does, on the evening its run closes: the exhibition's last day, or
// every exhibition day for a checklist that starts fresh each day.
// Two notices that evening: one 6 hours before midnight and a final one 2 hours before, both only for
// runs still unfinished. Exhibition runs have no late window, so lateReminderNotifiedAt is free to mark the final one.
// Inside the last 2 hours only the final notice goes, so nobody gets both at once.
const EXHIBITION_FINAL_CALL_HOURS = 2;
const exhibitionClosingNotice = (finalCall: boolean) => async (now: Date) => {
  const flag = finalCall ? checklistInstances.lateReminderNotifiedAt : checklistInstances.dueSoonNotifiedAt;
  const rows = await db.select().from(checklistInstances).where(and(
    isNull(flag), isNull(checklistInstances.cutoffTime), isNull(checklistInstances.lateUntilTime), parentNotDeletedExpr, unfinishedRunSql,
    eq(checklistInstances.recurrence, 'DAILY'),
    or(
      sql`${checklistInstances.periodEnd} > DATE_ADD(${checklistInstances.periodStart}, INTERVAL 1 DAY)`,
      inArray(checklistInstances.definitionId, db.select({ id: checklistDefinitions.id }).from(checklistDefinitions)
        .where(and(eq(checklistDefinitions.exhibitionReset, 'DAILY'), isNotNull(checklistDefinitions.exhibitionRanges)))),
    ),
    finalCall
      ? sql`${checklistInstances.periodEnd} > ${localNowExpr}`
      : sql`${checklistInstances.periodEnd} > DATE_ADD(${localNowExpr}, INTERVAL ${EXHIBITION_FINAL_CALL_HOURS} HOUR)`,
    sql`${checklistInstances.periodEnd} <= DATE_ADD(${localNowExpr}, INTERVAL ${finalCall ? EXHIBITION_FINAL_CALL_HOURS : EXHIBITION_CLOSING_HOURS} HOUR)`,
  )).limit(BATCH);
  if (!rows.length) return;
  const ids = rows.map((r) => r.id);
  const people = await assigneesOfRuns(ids);
  const tallies = await db.select({
    instanceId: checklistInstanceItems.instanceId,
    total: sql<number>`COUNT(*)`,
    done: sql<number>`SUM(CASE WHEN ${checklistInstanceItems.isDone} = 1 THEN 1 ELSE 0 END)`,
  }).from(checklistInstanceItems).where(inArray(checklistInstanceItems.instanceId, ids)).groupBy(checklistInstanceItems.instanceId);
  const tally = new Map(tallies.map((t) => [t.instanceId, { done: Number(t.done ?? 0), total: Number(t.total ?? 0) }]));
  await forEachLimit(rows, NOTIFY_PARALLEL, (r) => notificationService.notifyChecklistExhibitionClosing({
    _id: r.id, title: r.title, assigneeIds: people.get(r.id) ?? [], finalCall, ...(tally.get(r.id) ?? { done: 0, total: 0 }),
    oneDay: r.periodEnd.getTime() - r.periodStart.getTime() <= DAY_MS,
  }));
  await db.update(checklistInstances).set(finalCall ? { lateReminderNotifiedAt: now } : { dueSoonNotifiedAt: now }).where(inArray(checklistInstances.id, ids));
};
const exhibitionsClosingTonight = exhibitionClosingNotice(false);
const exhibitionsClosingSoon = exhibitionClosingNotice(true);

const LAST_DAY_FMT = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

// An exhibition's run shows only from its first day, so there is no run to send the usual "coming up" notice for.
// This tells the checklist's people the evening before, once: a notice already sent today for that checklist counts.
const exhibitionsStartingTomorrow = async (now: Date) => {
  const localNow = new Date(now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * MINUTE_MS);
  if (localNow.getUTCHours() < EXHIBITION_HEADS_UP_HOUR) return;
  const today = orgLocalDate(now);
  const tomorrow = new Date(new Date(`${today}T00:00:00.000Z`).getTime() + 24 * 60 * MINUTE_MS).toISOString().slice(0, 10);
  const todayStartUtc = new Date(new Date(`${today}T00:00:00.000Z`).getTime() - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * MINUTE_MS);

  const definitions = await db.select({ id: checklistDefinitions.id, name: checklistDefinitions.name, exhibitionRanges: checklistDefinitions.exhibitionRanges, exhibitionReset: checklistDefinitions.exhibitionReset })
    .from(checklistDefinitions)
    .where(and(eq(checklistDefinitions.isActive, true), isNull(checklistDefinitions.deletedAt), isNotNull(checklistDefinitions.exhibitionRanges)));

  for (const definition of definitions) {
    const starting = exhibitionStartingOn(definition.exhibitionRanges, tomorrow);
    if (!starting) continue;
    const links = await db.select({ userId: checklistDefinitionAssignees.userId }).from(checklistDefinitionAssignees)
      .where(eq(checklistDefinitionAssignees.definitionId, definition.id));
    const assigneeIds = [...new Set(links.map((l) => l.userId))];
    if (!assigneeIds.length) continue;
    const already = await db.select({ recipientId: notifications.recipientId }).from(notifications).where(and(
      eq(notifications.type, EXHIBITION_HEADS_UP_TYPE),
      inArray(notifications.recipientId, assigneeIds),
      sql`${notifications.createdAt} >= ${utcSql(todayStartUtc)}`,
      sql`${notifications.message} LIKE ${`"${definition.name.replace(/[\\%_]/g, (c) => `\\${c}`)}"%`}`,
    ));
    const told = new Set(already.map((a) => a.recipientId));
    const pending = assigneeIds.filter((id) => !told.has(id));
    if (!pending.length) continue;
    await notificationService.notifyChecklistExhibitionTomorrow({
      definitionId: definition.id, name: definition.name, assigneeIds: pending, place: starting.place,
      lastDay: LAST_DAY_FMT.format(new Date(`${starting.range.end}T00:00:00.000Z`)), reset: definition.exhibitionReset,
    });
  }
};

const NOTIFY_PARALLEL = 5;
const REMINDER_HOURS = 24;
const ESCALATE_HOURS = 48;
const HOUR_MS = 60 * MINUTE_MS;

const waitingSince = (r: { hodApprovedAt: Date | null; submittedAt: Date | null; updatedAt: Date }) => (r.hodApprovedAt ?? r.submittedAt ?? r.updatedAt).getTime();

const ticketApprovalChasers = async (now: Date) => {
  const pending = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), eq(tickets.status, 'PENDING_APPROVAL'),
  )).limit(BATCH);
  for (const t of pending) {
    const hours = (now.getTime() - waitingSince(t)) / HOUR_MS;
    if (hours >= ESCALATE_HOURS && !t.approvalEscalatedAt) {
      await notificationService.notifyApprovalEscalation({ _id: t.id, title: t.title }, 'TICKET', Math.floor(hours));
      await db.update(tickets).set({ approvalEscalatedAt: now, approvalReminderSentAt: t.approvalReminderSentAt ?? now }).where(eq(tickets.id, t.id));
    } else if (hours >= REMINDER_HOURS && !t.approvalReminderSentAt) {
      await notificationService.notifyPendingVerification(
        { _id: t.id, title: t.title, departmentId: t.departmentId, storeId: t.storeId, userId: t.userId, assigneeId: t.assigneeId, reviewerIds: [] },
        'TICKET', t.approvalStage ?? 'PC', Math.floor(hours),
      );
      await db.update(tickets).set({ approvalReminderSentAt: now }).where(eq(tickets.id, t.id));
    }
  }
};

const HEAD_REMINDER_HOURS = 4;
const CLAIM_REMINDER_HOURS = 4;
const HEAD_ESCALATE_HOURS = 24;
const STALE_WORK_HOURS = 24;
const TIMER_LOOKBACK_DAYS = 7;
const HEAD_WAIT_LOOKBACK_DAYS = 30;

const headsAllOnLeaveCheck = (now: Date) => {
  const known = new Map<string, boolean>();
  return async (departmentId: string | null): Promise<boolean> => {
    if (!departmentId) return false;
    const cached = known.get(departmentId);
    if (cached !== undefined) return cached;
    const heads = await activeDepartmentHeadIds(departmentId, []);
    const away = heads.length ? await leaveUserIdsOn(orgLocalDate(now), heads) : new Set<string>();
    const result = heads.length > 0 && away.size >= heads.length;
    known.set(departmentId, result);
    return result;
  };
};

const escalationDue = (last: Date | null, now: Date) => !last || now.getTime() - last.getTime() >= HEAD_ESCALATE_HOURS * HOUR_MS;

const headDecisionChasers = async (now: Date) => {
  const floor = new Date(now.getTime() - HEAD_WAIT_LOOKBACK_DAYS * 24 * HOUR_MS);
  const waiting = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), eq(tickets.awaitingHeadApproval, true), gt(tickets.createdAt, floor),
  )).limit(BATCH);
  const headsAway = headsAllOnLeaveCheck(now);
  for (const t of waiting) {
    const hours = (now.getTime() - t.createdAt.getTime()) / HOUR_MS;
    const unreachable = hours >= 1 && await headsAway(t.departmentId);
    if ((hours >= HEAD_ESCALATE_HOURS || unreachable) && escalationDue(t.headEscalatedAt, now)) {
      await notificationService.notifyHeadDecisionEscalation({ _id: t.id, title: t.title }, Math.floor(hours));
      await db.update(tickets).set({ headEscalatedAt: now, headReminderSentAt: t.headReminderSentAt ?? now }).where(eq(tickets.id, t.id));
    } else if (hours >= HEAD_REMINDER_HOURS && !t.headReminderSentAt) {
      await notificationService.notifyHeadDecisionReminder({ _id: t.id, title: t.title, departmentId: t.departmentId, userId: t.userId, headClaimedBy: t.headClaimedBy }, Math.floor(hours));
      await db.update(tickets).set({ headReminderSentAt: now }).where(eq(tickets.id, t.id));
    }
  }
};

const taskHeadDecisionChasers = async (now: Date) => {
  const floor = new Date(now.getTime() - HEAD_WAIT_LOOKBACK_DAYS * 24 * HOUR_MS);
  const waiting = await db.select().from(tasks).where(and(
    isNull(tasks.deletedAt), isNull(tasks.declinedAt), eq(tasks.awaitingHeadApproval, true), gt(tasks.createdAt, floor),
  )).limit(BATCH);
  const pendingRows = waiting.length
    ? await db.select({ taskId: taskDepartmentApprovals.taskId, departmentId: taskDepartmentApprovals.departmentId }).from(taskDepartmentApprovals)
      .where(and(inArray(taskDepartmentApprovals.taskId, waiting.map((t) => t.id)), eq(taskDepartmentApprovals.status, 'pending')))
    : [];
  const pendingByTask = groupValues(pendingRows, (row) => row.taskId, (row) => row.departmentId);
  const headsAway = headsAllOnLeaveCheck(now);
  for (const t of waiting) {
    const hours = (now.getTime() - t.createdAt.getTime()) / HOUR_MS;
    const pendingDepartments = pendingByTask.get(t.id) ?? (t.departmentId ? [t.departmentId] : []);
    let unreachable = false;
    if (hours >= 1) {
      for (const departmentId of pendingDepartments) {
        if (await headsAway(departmentId)) { unreachable = true; break; }
      }
    }
    if ((hours >= HEAD_ESCALATE_HOURS || unreachable) && escalationDue(t.headEscalatedAt, now)) {
      await notificationService.notifyTaskHeadDecisionEscalation({ _id: t.id, title: t.title }, Math.floor(hours));
      await db.update(tasks).set({ headEscalatedAt: now, headReminderSentAt: t.headReminderSentAt ?? now }).where(eq(tasks.id, t.id));
    } else if (hours >= HEAD_REMINDER_HOURS && !t.headReminderSentAt) {
      await notificationService.notifyTaskHeadDecisionReminder({ _id: t.id, title: t.title, departmentId: t.departmentId, departmentIds: pendingByTask.get(t.id), userId: t.userId }, Math.floor(hours));
      await db.update(tasks).set({ headReminderSentAt: now }).where(eq(tasks.id, t.id));
    }
  }
};

/** One reminder per hand-off: a ticket approved but still not claimed after CLAIM_REMINDER_HOURS. */
const unclaimedTicketChasers = async (now: Date) => {
  const openedBefore = new Date(now.getTime() - CLAIM_REMINDER_HOURS * HOUR_MS);
  const floor = new Date(now.getTime() - HEAD_WAIT_LOOKBACK_DAYS * 24 * HOUR_MS);
  const waiting = await db.select().from(tickets).where(and(
    AWAITING_CLAIM,
    lte(tickets.claimOpenedAt, openedBefore), gt(tickets.claimOpenedAt, floor),
    or(isNull(tickets.claimReminderSentAt), lt(tickets.claimReminderSentAt, tickets.claimOpenedAt)),
  )).limit(BATCH);
  for (const t of waiting) {
    const hours = Math.floor((now.getTime() - t.claimOpenedAt!.getTime()) / HOUR_MS);
    await notificationService.notifyTicketClaimReminder({ _id: t.id, title: t.title, departmentId: t.departmentId, assigneeId: t.assigneeId }, hours);
    await db.update(tickets).set({ claimReminderSentAt: now }).where(eq(tickets.id, t.id));
  }
};

const staleWorkNudges = async (now: Date) => {
  const quietBefore = new Date(now.getTime() - STALE_WORK_HOURS * HOUR_MS);
  const floor = new Date(now.getTime() - TIMER_LOOKBACK_DAYS * 24 * HOUR_MS);
  const lastTouch = sql`COALESCE((SELECT MAX(su.createdAt) FROM TicketStatusUpdate su WHERE su.ticketId = Ticket.id AND su.toStatus = 'IN_PROGRESS'), Ticket.updatedAt)`;
  const quiet = await db.select({ ticket: tickets, lastTouch }).from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), eq(tickets.awaitingHeadApproval, false), eq(tickets.status, 'IN_PROGRESS'), isNotNull(tickets.assigneeId),
    sql`${lastTouch} <= ${utcSql(quietBefore)}`, sql`${lastTouch} > ${utcSql(floor)}`,
    sql`(${tickets.staleNudgeSentAt} IS NULL OR ${tickets.staleNudgeSentAt} < ${lastTouch})`,
  )).limit(BATCH);
  for (const { ticket: t, lastTouch: touched } of quiet) {
    const hours = Math.floor((now.getTime() - new Date(touched as unknown as string).getTime()) / HOUR_MS);
    await notificationService.notifyStaleWork({ _id: t.id, title: t.title, assigneeId: t.assigneeId }, hours);
  }
  if (quiet.length) await db.update(tickets).set({ staleNudgeSentAt: now }).where(inArray(tickets.id, quiet.map((q) => q.ticket.id)));
};

const taskApprovalChasers = async (now: Date) => {
  const pending = await db.select().from(tasks).where(and(isNull(tasks.deletedAt), eq(tasks.status, 'pending_approval'))).limit(BATCH);
  const completionRows = pending.length
    ? await db.select({ taskId: taskDepartmentApprovals.taskId, departmentId: taskDepartmentApprovals.departmentId }).from(taskDepartmentApprovals)
      .where(and(inArray(taskDepartmentApprovals.taskId, pending.map((t) => t.id)), eq(taskDepartmentApprovals.completionStatus, 'pending')))
    : [];
  const completionByTask = groupValues(completionRows, (row) => row.taskId, (row) => row.departmentId);
  for (const t of pending) {
    const hours = (now.getTime() - waitingSince(t)) / HOUR_MS;
    if (hours >= ESCALATE_HOURS && !t.approvalEscalatedAt) {
      await notificationService.notifyApprovalEscalation({ _id: t.id, title: t.title }, 'TASK', Math.floor(hours));
      await db.update(tasks).set({ approvalEscalatedAt: now, approvalReminderSentAt: t.approvalReminderSentAt ?? now }).where(eq(tasks.id, t.id));
    } else if (hours >= REMINDER_HOURS && !t.approvalReminderSentAt) {
      await notificationService.notifyPendingVerification(
        { _id: t.id, title: t.title, departmentId: t.departmentId, departmentIds: completionByTask.get(t.id), userId: t.userId, assigneeId: t.assigneeId, reviewerIds: [] },
        'TASK', t.approvalStage ?? 'PC', Math.floor(hours),
      );
      await db.update(tasks).set({ approvalReminderSentAt: now }).where(eq(tasks.id, t.id));
    }
  }
};

const OVERDUE_HEAD_HOURS = 2;
const OVERDUE_HEAD_FLOOR_HOURS = 72;

const nameOf = (u: { firstName: string; lastName: string | null }) => `${u.firstName}${u.lastName ? ` ${u.lastName}` : ''}`;

const overdueHeadChasers = async (now: Date) => {
  const cutoff = new Date(now.getTime() - OVERDUE_HEAD_HOURS * HOUR_MS);
  const floor = new Date(now.getTime() - OVERDUE_HEAD_FLOOR_HOURS * HOUR_MS);

  const lateTickets = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), eq(tickets.awaitingHeadApproval, false), eq(tickets.isOverdue, true),
    isNotNull(tickets.overdueNotifiedAt), isNull(tickets.overdueHeadNotifiedAt), isNotNull(tickets.assigneeId),
    notInArray(tickets.status, ['CLOSED', 'PENDING_APPROVAL']), lte(tickets.tatDueAt, cutoff), gt(tickets.tatDueAt, floor),
  )).limit(BATCH);
  if (lateTickets.length) {
    const workers = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, departmentId: users.departmentId })
      .from(users).where(inArray(users.id, lateTickets.map((t) => t.assigneeId as string)));
    const byId = new Map(workers.map((w) => [w.id, w]));
    const done = await sendEach(lateTickets, (t) => {
      const worker = byId.get(t.assigneeId as string);
      const departments = [t.departmentId, worker?.departmentId].filter((d): d is string => Boolean(d));
      return notificationService.notifyOverdueHeadChase(
        { _id: t.id, title: t.title, departmentIds: [...new Set(departments)], workerIds: [t.assigneeId as string] },
        'TICKET', Math.max(1, Math.floor((now.getTime() - t.tatDueAt!.getTime()) / HOUR_MS)), worker ? nameOf(worker) : null,
      );
    });
    if (done.length) await db.update(tickets).set({ overdueHeadNotifiedAt: now }).where(inArray(tickets.id, done));
  }

  const lateTasks = await db.select().from(tasks).where(and(
    isNull(tasks.deletedAt), isNull(tasks.declinedAt), eq(tasks.awaitingHeadApproval, false),
    isNotNull(tasks.overdueNotifiedAt), isNull(tasks.overdueHeadNotifiedAt), isNotNull(tasks.dueDate),
    notInArray(tasks.status, ['done', 'draft', 'pending_approval']), lte(tasks.dueDate, cutoff), gt(tasks.dueDate, floor),
  )).limit(BATCH);
  if (lateTasks.length) {
    const people = await assigneesOfTasks(lateTasks.map((t) => t.id), new Map(lateTasks.map((t) => [t.id, t.assigneeId])));
    const everyone = [...new Set([...people.values()].flat())];
    const workers = everyone.length
      ? await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, departmentId: users.departmentId }).from(users).where(inArray(users.id, everyone))
      : [];
    const byId = new Map(workers.map((w) => [w.id, w]));
    const done = await sendEach(lateTasks, (t) => {
      const workerIds = people.get(t.id) ?? [];
      const departments = [t.departmentId, ...workerIds.map((id) => byId.get(id)?.departmentId)].filter((d): d is string => Boolean(d));
      const first = workerIds[0] ? byId.get(workerIds[0]) : undefined;
      const label = first ? `${nameOf(first)}${workerIds.length > 1 ? ` and ${workerIds.length - 1} more` : ''}` : null;
      return notificationService.notifyOverdueHeadChase(
        { _id: t.id, title: t.title, departmentIds: [...new Set(departments)], workerIds },
        'TASK', Math.max(1, Math.floor((now.getTime() - t.dueDate!.getTime()) / HOUR_MS)), label,
      );
    });
    if (done.length) await db.update(tasks).set({ overdueHeadNotifiedAt: now }).where(inArray(tasks.id, done));
  }
};

const overdueEscalations = async (now: Date) => {
  const cutoff = new Date(now.getTime() - REMINDER_HOURS * HOUR_MS);
  const floor = new Date(now.getTime() - 72 * HOUR_MS);
  const lateTickets = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), isNull(tickets.overdueEscalatedAt), eq(tickets.isOverdue, true),
    notInArray(tickets.status, ['CLOSED', 'PENDING_APPROVAL']), lte(tickets.tatDueAt, cutoff), gt(tickets.tatDueAt, floor),
  )).limit(BATCH);
  await forEachLimit(lateTickets, NOTIFY_PARALLEL, (t) => notificationService.notifyOverdueEscalation({ _id: t.id, title: t.title }, 'TICKET'));
  if (lateTickets.length) await db.update(tickets).set({ overdueEscalatedAt: now }).where(inArray(tickets.id, lateTickets.map((t) => t.id)));

  const lateTasks = await db.select().from(tasks).where(and(
    isNull(tasks.deletedAt), eq(tasks.awaitingHeadApproval, false), isNull(tasks.overdueEscalatedAt), notInArray(tasks.status, ['done', 'draft', 'pending_approval']),
    isNotNull(tasks.dueDate), lte(tasks.dueDate, cutoff), gt(tasks.dueDate, floor),
  )).limit(BATCH);
  await forEachLimit(lateTasks, NOTIFY_PARALLEL, (t) => notificationService.notifyOverdueEscalation({ _id: t.id, title: t.title }, 'TASK'));
  if (lateTasks.length) await db.update(tasks).set({ overdueEscalatedAt: now }).where(inArray(tasks.id, lateTasks.map((t) => t.id)));
};

const unassignedReminders = async (now: Date) => {
  const cutoff = new Date(now.getTime() - REMINDER_HOURS * HOUR_MS);
  const floor = new Date(now.getTime() - 72 * HOUR_MS);
  const openTickets = await db.select().from(tickets).where(and(
    isNull(tickets.deletedAt), isNull(tickets.declinedAt), isNull(tickets.assigneeId), isNull(tickets.unassignedNotifiedAt),
    eq(tickets.status, 'OPEN'), eq(tickets.awaitingHeadApproval, false),
    sql`COALESCE(${tickets.assignmentApprovedAt}, ${tickets.createdAt}) <= ${cutoff}`, sql`COALESCE(${tickets.assignmentApprovedAt}, ${tickets.createdAt}) > ${floor}`,
  )).limit(BATCH);
  await forEachLimit(openTickets, NOTIFY_PARALLEL, (t) => notificationService.notifyUnassignedReminder({ _id: t.id, title: t.title, departmentId: t.departmentId }, 'TICKET'));
  if (openTickets.length) await db.update(tickets).set({ unassignedNotifiedAt: now }).where(inArray(tickets.id, openTickets.map((t) => t.id)));

  const openTasks = await db.select().from(tasks).where(and(
    isNull(tasks.deletedAt), eq(tasks.awaitingHeadApproval, false), isNull(tasks.assigneeId), isNull(tasks.unassignedNotifiedAt),
    notInArray(tasks.status, ['done', 'draft', 'pending_approval']), lte(tasks.createdAt, cutoff), gt(tasks.createdAt, floor),
  )).limit(BATCH);
  const withHelpers = openTasks.length
    ? new Set((await db.select({ id: taskAdditionalAssignees.taskId }).from(taskAdditionalAssignees).where(inArray(taskAdditionalAssignees.taskId, openTasks.map((t) => t.id)))).map((r) => r.id))
    : new Set<string>();
  const unowned = openTasks.filter((t) => !withHelpers.has(t.id));
  await forEachLimit(unowned, NOTIFY_PARALLEL, (t) => notificationService.notifyUnassignedReminder({ _id: t.id, title: t.title, departmentId: t.departmentId }, 'TASK'));
  if (unowned.length) await db.update(tasks).set({ unassignedNotifiedAt: now }).where(inArray(tasks.id, unowned.map((t) => t.id)));
};

export const startDueReminders = () => {
  scheduleJob('due-reminders', '*/5 * * * *', 5, async () => {
    const failures: Error[] = [];
    const settings = settingsService.getCached();
    const now = new Date();
    if (settings.notifyTaskDeadlineReminders) {
      await safely('tickets due soon', () => ticketsDueSoon(now), failures);
      await safely('tickets overdue', () => ticketsOverdue(now), failures);
      await safely('delegations due soon', () => tasksDueSoon(now), failures);
      await safely('delegations overdue', () => tasksOverdue(now), failures);
      await safely('to-dos due soon', () => todosDueSoon(now), failures);
      await safely('to-dos overdue', () => todosOverdue(now), failures);
      await safely('overdue head reminders', () => overdueHeadChasers(now), failures);
      await safely('overdue escalations', () => overdueEscalations(now), failures);
      await safely('unassigned reminders', () => unassignedReminders(now), failures);
      await safely('ticket approvals', () => ticketApprovalChasers(now), failures);
      await safely('head decisions', () => headDecisionChasers(now), failures);
      await safely('delegation head decisions', () => taskHeadDecisionChasers(now), failures);
      await safely('stale work', () => staleWorkNudges(now), failures);
      await safely('unclaimed tickets', () => unclaimedTicketChasers(now), failures);
      await safely('delegation approvals', () => taskApprovalChasers(now), failures);
    }
    if (settings.notifyChecklistOverdueReminders) {
      await safely('checklists due soon', () => checklistsDueSoon(now), failures);
      await safely('pending checklists', () => sendPendingNotices(now), failures);
      await safely('checklists opened', () => checklistsOpened(now), failures);
      await safely('exhibitions closing tonight', () => exhibitionsClosingTonight(now), failures);
      await safely('exhibitions closing soon', () => exhibitionsClosingSoon(now), failures);
      await safely('exhibitions starting tomorrow', () => exhibitionsStartingTomorrow(now), failures);
    }
    if (failures.length) throw new AggregateError(failures, `${failures.length} reminder step(s) failed: ${failures.map((f) => f.message).join('; ').slice(0, 600)}`);
  });
};
