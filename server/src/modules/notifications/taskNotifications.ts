import { db } from '../../config/db.js';
import { notifications, users } from '../../db/schema/core.js';
import { taskDepartmentApprovals } from '../../db/schema/index.js';
import { eq, and, inArray, ne } from 'drizzle-orm';
import { departmentHeadIds, reportingDepartmentIdsOf } from '../departments/departmentTeams.js';
import { notifyMany, formatWaiting, activeVerifierIds, activeEscalationIds } from './notificationCore.js';

const pendingDepartmentIds = (task: { departmentId?: string | null; departmentIds?: string[] }): string[] =>
  task.departmentIds?.length ? task.departmentIds : task.departmentId ? [task.departmentId.toString()] : [];

const HEAD_NOTICE_TYPES = ['TASK_AWAITING_HEAD', 'TASK_AWAITING_HEAD_REMINDER', 'TASK_AWAITING_HEAD_ESCALATION'];

const settleHeadNotices = async (taskId: string, deciderId: string, scope: 'department' | 'everyone') => {
  let recipientIds: string[] | null = null;
  if (scope === 'department') {
    const [decider] = await db.select({ role: users.role, departmentId: users.departmentId }).from(users).where(eq(users.id, deciderId)).limit(1);
    if (!decider?.departmentId) return;
    // A head who still has another department of this delegation to decide for keeps the notice.
    const pending = await db.select({ departmentId: taskDepartmentApprovals.departmentId }).from(taskDepartmentApprovals)
      .where(and(eq(taskDepartmentApprovals.taskId, taskId), eq(taskDepartmentApprovals.status, 'pending')));
    const stillAsked = await departmentHeadIds(pending.map((row) => row.departmentId));
    recipientIds = await departmentHeadIds([decider.departmentId, ...await reportingDepartmentIdsOf(decider)], [deciderId, ...stillAsked]);
    if (!recipientIds.length) return;
  }
  await db.update(notifications).set({ isRead: true }).where(and(
    eq(notifications.taskId, taskId),
    inArray(notifications.type, HEAD_NOTICE_TYPES),
    ne(notifications.recipientId, deciderId),
    eq(notifications.isRead, false),
    recipientIds ? inArray(notifications.recipientId, recipientIds) : undefined,
  ));
};

export const notifyTaskAwaitingHead = async (task: { _id: string; title: string; departmentId?: string | null; departmentIds?: string[]; userId?: string | null }) => {
  const departmentIds = pendingDepartmentIds(task);
  if (!departmentIds.length) return [];
  const raiserId = task.userId ? task.userId.toString() : null;
  const heads = await departmentHeadIds(departmentIds);
  return notifyMany(heads.filter((id) => id !== raiserId), {
    type: 'TASK_AWAITING_HEAD',
    title: 'New delegation needs your approval',
    message: `"${task.title}" was given to your department. Approve it first, then the team can start.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskHeadDecisionReminder = async (task: { _id: string; title: string; departmentId?: string | null; departmentIds?: string[]; userId?: string | null }, hoursWaiting: number) => {
  const departmentIds = pendingDepartmentIds(task);
  if (!departmentIds.length) return [];
  const raiserId = task.userId ? task.userId.toString() : null;
  const heads = await departmentHeadIds(departmentIds);
  return notifyMany(heads.filter((id) => id !== raiserId), {
    type: 'TASK_AWAITING_HEAD_REMINDER',
    title: 'A delegation is waiting for your decision',
    message: `"${task.title}" has waited ${formatWaiting(hoursWaiting)}. Nobody can start until you approve or decline it.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskHeadDecisionEscalation = async (task: { _id: string; title: string }, hoursWaiting: number) => {
  return notifyMany(await activeEscalationIds(), {
    type: 'TASK_AWAITING_HEAD_ESCALATION',
    title: 'Department head has not decided',
    message: `"${task.title}" has waited ${formatWaiting(hoursWaiting)} for the department head. You can approve or decline it now.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskHeadApproved = async (task: { _id: string; title: string; userId?: string | null; assigneeId?: string | null; additionalAssigneeIds?: string[] }, actorId: string) => {
  await settleHeadNotices(task._id.toString(), actorId, 'department');
  const ids = [task.assigneeId?.toString(), task.userId?.toString(), ...(task.additionalAssigneeIds ?? []).map((id) => id.toString())].filter((id): id is string => !!id && id !== actorId);
  const [approver] = await db.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, actorId)).limit(1);
  const approverName = approver ? `${approver.firstName}${approver.lastName ? ` ${approver.lastName}` : ''}` : null;
  return notifyMany(ids, {
    type: 'TASK_ASSIGNMENT_APPROVED',
    title: 'Delegation approved, you can start',
    message: `${approverName ? `${approverName}, the department head, approved` : 'The department head approved'} "${task.title}". The team can work on it now.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskPartlyApproved = async (task: { _id: string; title: string; userId?: string | null }, remaining: number, actorId: string) => {
  await settleHeadNotices(task._id.toString(), actorId, 'department');
  const raiserId = task.userId?.toString();
  if (!raiserId || raiserId === actorId) return [];
  const [approver] = await db.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, actorId)).limit(1);
  const approverName = approver ? `${approver.firstName}${approver.lastName ? ` ${approver.lastName}` : ''}` : 'A department head';
  return notifyMany([raiserId], {
    type: 'TASK_ASSIGNMENT_APPROVED',
    title: 'One department approved your delegation',
    message: `${approverName} approved "${task.title}". Waiting for ${remaining} more department${remaining === 1 ? '' : 's'} before work can start.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskTeamRemoved = async (task: { _id: string; title: string; userId: string }, removedIds: string[], departmentName: string, actorId: string) => {
  await settleHeadNotices(task._id.toString(), actorId, 'department');
  const recipientIds = [...new Set([task.userId.toString(), ...removedIds])].filter((id) => id !== actorId);
  return notifyMany(recipientIds, {
    type: 'TASK_TEAM_REMOVED',
    title: 'Team taken off a delegation',
    message: `The ${departmentName} team was taken off "${task.title}". The other people on it carry on.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskDeclined = async (task: { _id: string; title: string; userId: string; assigneeId?: string | null; additionalAssigneeIds?: string[] }, reason: string, actorId: string) => {
  await settleHeadNotices(task._id.toString(), actorId, 'everyone');
  const recipientIds = [task.userId?.toString(), task.assigneeId?.toString(), ...(task.additionalAssigneeIds ?? []).map((id) => id.toString())].filter((id): id is string => !!id && id !== actorId);
  return notifyMany(recipientIds, {
    type: 'TASK_DECLINED',
    title: 'Delegation declined',
    message: `"${task.title}" was declined by the department: ${reason}`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskAssigned = async (task: { _id: string; title: string; userId: string; assigneeId?: string | null; additionalAssigneeIds?: string[] }) => {
  const creatorId = task.userId.toString();
  const recipientIds = [
    ...(task.assigneeId ? [task.assigneeId.toString()] : []),
    ...(task.additionalAssigneeIds ?? []).map((id) => id.toString()),
  ].filter((id) => id !== creatorId);

  if (!recipientIds.length) return [];

  const [creator] = await db
    .select({ firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(eq(users.id, creatorId))
    .limit(1);
  const creatorName = creator ? `${creator.firstName} ${creator.lastName ?? ''}`.trim() : 'Someone';

  return notifyMany(recipientIds, {
    type: 'TASK_ASSIGNED',
    title: 'New delegation assigned',
    message: `${creatorName} assigned you a new delegation: "${task.title}". Kindly review.`,
    taskId: task._id.toString(),
  });
}

export const notifyTaskUnassigned = async (task: { _id: string; title: string; departmentId?: string | null }, actorId: string) => {
  let recipientIds: string[] = [];
  if (task.departmentId) recipientIds = await departmentHeadIds([task.departmentId]);
  if (!recipientIds.length) recipientIds = await activeVerifierIds();
  recipientIds = recipientIds.filter((id) => id !== actorId);

  return notifyMany(recipientIds, {
    type: 'TASK_ASSIGNED',
    title: 'New delegation needs a person',
    message: `"${task.title}" was raised and nobody is working on it yet. Pick someone for it.`,
    taskId: task._id,
  });
}

export const notifyTaskOverdue = async (task: { _id: string; title: string; assigneeIds: string[]; creatorId?: string | null }) => {
  return notifyMany([...task.assigneeIds, ...(task.creatorId ? [task.creatorId] : [])], {
    type: 'TASK_OVERDUE',
    title: 'Delegation overdue',
    message: `"${task.title}" has passed its due time and is not handed in yet.`,
    taskId: task._id,
  });
}

export const notifyTaskDueSoon = async (task: { _id: string; title: string; assigneeIds: string[]; minutesLeft: number; dueAt: string }) => {
  return notifyMany(task.assigneeIds, {
    type: 'TASK_DUE_SOON',
    title: 'Delegation due soon',
    message: `"${task.title}" is due at ${task.dueAt}, in about ${task.minutesLeft} min.`,
    taskId: task._id,
  });
}
