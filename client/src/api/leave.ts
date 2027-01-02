import type { DayPart } from '../lib/dayPart';
import { apiFetch } from './http';

/** PENDING waits for the HOD, Admin or PC, whoever decides first. PENDING_FINAL is left from the old two-step flow and waits the same way. */
export type LeaveStatus = 'PENDING' | 'PENDING_FINAL' | 'APPROVED' | 'DECLINED';

export interface LeaveEntry {
  id: string;
  userId: string;
  userName: string;
  departmentId: string | null;
  departmentName: string | null;
  startDate: string;
  endDate: string;
  dayPart: DayPart;
  status: LeaveStatus;
  reason: string | null;
  declineNote: string | null;
  createdByName: string | null;
  hodApprovedByName: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  /** Only on older leave: the system used to approve what nobody decided in time. */
  autoApproved: boolean;
  /** A day after it was asked: a decision later than this is late. Null on a colleague's leave. */
  decideBy: string | null;
  createdAt: string;
  openTickets: number;
  openDelegations: number;
  mine: boolean;
  /** Undecided, and the department has an HOD who can decide it. */
  awaitsHod: boolean;
  canDecide: boolean;
  /** Approved, and this person may still reject it. */
  canTakeBack: boolean;
  canRemove: boolean;
}

export interface NewLeave {
  userId: string;
  startDate: string;
  endDate: string;
  dayPart: DayPart;
  reason?: string;
}

/** One person, the days, and which part of them. */
export type LeaveDaysAsked = Pick<NewLeave, 'userId' | 'startDate' | 'endDate' | 'dayPart'>;

export interface LeavePreview {
  runs: number;
  /** Very critical checklists nobody else would do on those days. */
  uncovered: string[];
  openTickets: number;
  openDelegations: number;
}

export interface LeaveRules {
  backdateDays: number;
  /** Where a half day splits, such as 14:00. */
  halfDayTime: string;
}

export const leaveApi = {
  rules: () => apiFetch<{ success: boolean; data: LeaveRules }>('/leave/rules').then((r) => r.data),
  list: () => apiFetch<{ success: boolean; data: LeaveEntry[] }>('/leave').then((r) => r.data),
  preview: (params: LeaveDaysAsked) =>
    apiFetch<{ success: boolean; data: LeavePreview }>(`/leave/preview?${new URLSearchParams({ ...params }).toString()}`).then((r) => r.data),
  create: (payload: NewLeave) =>
    apiFetch<{ success: boolean; status: LeaveStatus; removedRuns: number; openTickets: number; openDelegations: number }>('/leave', { method: 'POST', body: JSON.stringify(payload) }),
  approve: (id: string, options: { keepalive?: boolean } = {}) =>
    apiFetch<{ success: boolean; data: { status: LeaveStatus; removedRuns: number } }>(`/leave/${id}/approve`, { method: 'POST', ...options }).then((r) => r.data),
  decline: (id: string, note?: string) =>
    apiFetch<{ success: boolean; data: { status: LeaveStatus; removedRuns: number } }>(`/leave/${id}/decline`, { method: 'POST', body: JSON.stringify({ note }) }).then((r) => r.data),
  /** Rejects leave that was approved before. The reason is required. */
  takeBack: (id: string, note: string) =>
    apiFetch<{ success: boolean }>(`/leave/${id}/take-back`, { method: 'POST', body: JSON.stringify({ note }) }),
  remove: (id: string) => apiFetch<{ success: boolean }>(`/leave/${id}`, { method: 'DELETE' }),
};

export interface LeaveDepartmentStat { id: string | null; name: string; people: number; personDays: number }
export interface LeaveStats {
  from: string;
  to: string;
  total: number;
  approved: number;
  pending: number;
  declined: number;
  people: number;
  personDays: number;
  byDepartment: LeaveDepartmentStat[];
  /** Active people in the filtered team, and how many joined in the last 30 days. */
  headcount: { active: number; joinedLast30Days: number };
}

export const leaveStatsApi = {
  get: (from: string, to: string, scope: { storeId?: string; departmentId?: string } = {}) =>
    apiFetch<{ success: boolean; data: LeaveStats }>(`/leave/stats?${new URLSearchParams({ from, to, ...scope }).toString()}`).then((r) => r.data),
};
