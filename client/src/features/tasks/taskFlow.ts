import type { Task } from '../../api/task';
import { leadsDepartment, type DepartmentLead } from '../../lib/departmentHead';

type Profile = DepartmentLead & { id: string };
type Viewer = Profile | null | undefined;
type Viewers = Viewer | readonly Profile[];

const profilesOf = (viewers: Viewers): readonly Profile[] => (!viewers ? [] : 'role' in viewers ? [viewers] : viewers);
type FlowTask = Pick<Task, 'departmentId' | 'departmentApprovals'>;

const isLeadership = (user: Viewer): boolean => !!user && (user.role === 'ADMIN' || user.role === 'PC');

export const canDecideOnTask = (task: FlowTask, viewers: Viewers): boolean => profilesOf(viewers).some((profile) => decideAs(task, profile));

const decideAs = (task: FlowTask, user: Viewer): boolean => {
  if (isLeadership(user)) return true;
  return leadsDepartment(user, task.departmentId) || !!task.departmentApprovals?.some((a) => leadsDepartment(user, a.departmentId));
};

export const canApproveTaskNow = (task: FlowTask, viewers: Viewers): boolean => profilesOf(viewers).some((profile) => approveNowAs(task, profile));

const approveNowAs = (task: FlowTask, user: Viewer): boolean => {
  if (isLeadership(user)) return true;
  const rows = task.departmentApprovals ?? [];
  if (rows.length === 0) return leadsDepartment(user, task.departmentId);
  return rows.some((a) => a.status === 'pending' && leadsDepartment(user, a.departmentId));
};

export const taskFlowState = (task: Task, user: Viewers) => {
  const declined = !!task.declinedAt;
  const awaiting = !!task.awaitingHeadApproval && !declined;
  return {
    declined,
    awaiting,
    needsMyDecision: awaiting && canApproveTaskNow(task, user),
    headApproved: !awaiting && !declined && !!task.assignmentApprovedAt,
  };
};

export const awaitingRequests = (tasks: readonly Task[], user: Viewers, includeAll = false): Task[] =>
  tasks
    .filter((t) => !!t.awaitingHeadApproval && !t.declinedAt && !t.deletedAt && !!user && (includeAll || canApproveTaskNow(t, user)))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
