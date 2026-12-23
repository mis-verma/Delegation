import { apiFetch } from './http';

export type ExceptionKind = 'TICKET_OVERDUE' | 'TICKET_STALE' | 'TASK_OVERDUE' | 'CHECKLIST_MISSED';

export interface ExceptionItem {
  id: string;
  kind: ExceptionKind;
  severity: 'high' | 'medium';
  title: string;
  detail: string;
  storeName: string | null;
  since: string;
  link: string;
  userId: string | null;
  person: string | null;
  remindedAt: string | null;
}

export interface ExceptionTotals {
  tickets: number;
  delegations: number;
  missedRuns: number;
  high: number;
}

export const exceptionApi = {
  totals: (): Promise<ExceptionTotals> =>
    apiFetch<{ success: boolean; data: ExceptionTotals }>('/exceptions/totals').then((r) => r.data),

  list: (): Promise<ExceptionItem[]> =>
    apiFetch<{ success: boolean; data: ExceptionItem[] }>('/exceptions').then((r) => r.data),
};

export type AttentionLevel = 'red' | 'orange';
export type RunState = 'submitted' | 'missed' | 'not_started' | 'in_progress' | 'to_submit' | 'sent_back' | 'upcoming';
export type DayState = 'done' | 'partial' | 'missed' | 'open' | 'none' | 'noExhibition';

export interface PersonStatus {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  departmentName: string | null;
  storeName: string | null;
  level: AttentionLevel;
  dueToday: number;
  submittedRuns: number;
  missedRuns: number;
  notStartedRuns: number;
  inProgressRuns: number;
  toSubmitRuns: number;
  sentBackRuns: number;
  closingSoon: number;
  overdueTickets: number;
  openTickets: number;
  overdueDelegations: number;
  openDelegations: number;
  missedStreak: number;
  lastRemindedAt: string | null;
}

export interface DayCell {
  date: string;
  state: DayState;
  total: number;
  missed: number;
  done: number;
  /** Filled after the deadline. */
  late?: number;
  /** Today only: begun but not filled yet. */
  started?: number;
  /** Today only: not open for filling yet. */
  upcoming?: number;
}

export interface TodayRun {
  id: string;
  userId: string;
  title: string;
  storeName: string | null;
  state: RunState;
  deadline: string;
  opensTime: string | null;
  cutoffTime: string | null;
  doneItems: number;
  totalItems: number;
  closingSoon: boolean;
}

export interface PersonAttentionDetail {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  phone: string | null;
  isActive: boolean;
  departmentName: string | null;
  storeName: string | null;
  runs: TodayRun[];
  tickets: { id: string; title: string; status: string; priority: string; tatDueAt: string | null; isOverdue: boolean }[];
  delegations: { id: string; title: string; status: string; dueDate: string | null; overdue: boolean }[];
  week: DayCell[];
  missedStreak: number;
  lastRemindedAt: string | null;
  generatedAt: string;
}

export interface HeatmapRow {
  userId: string;
  name: string;
  avatarUrl: string | null;
  departmentName: string | null;
  storeName?: string | null;
  cells: DayCell[];
  due: number;
  missed: number;
  fillRate: number | null;
  missedStreak: number;
  questionsDue?: number;
  questionsDone?: number;
  questionsPct?: number | null;
  runsDue?: number;
  runsOnTime?: number;
  metDeadlinePct?: number | null;
  answersGood?: number;
  answersChecked?: number;
  compliancePct?: number | null;
}

export interface FillTotals {
  due: number;
  done: number;
  onTime: number;
  late: number;
  missed: number;
  completionPct: number | null;
  onTimePct: number | null;
}

export interface MissedChecklist {
  definitionId: string;
  name: string;
  missed: number;
  due: number;
}

export interface FillHeatmap {
  from: string;
  to: string;
  today: string;
  days: string[];
  people: HeatmapRow[];
  /** Each checklist once, however many people share it. */
  totals?: FillTotals;
  mostMissed?: MissedChecklist[];
  worstWeekday?: { weekday: number; missed: number; due: number } | null;
}

export interface RemindResult {
  sent: number;
  skipped: number;
  notAllowed: number;
}

export interface TeamApprovals {
  met: number;
  breached: number;
  pending: number;
  rate: number | null;
  decided: number;
  avgDecisionHours: number | null;
  waiting: { total: { now: number; over24h: number } };
}

export interface ApprovalDay {
  date: string;
  submitted: number;
  rate: number | null;
}

export interface ActionPoints {
  openTickets: number;
  overdueTickets: number;
  openDelegations: number;
  overdueDelegations: number;
  sentBackRuns: number;
}

const withFilter = (path: string, filter: { departmentId?: string; storeId?: string } = {}) => {
  const q = new URLSearchParams();
  if (filter.departmentId) q.set('departmentId', filter.departmentId);
  if (filter.storeId) q.set('storeId', filter.storeId);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
};

export const peopleApi = {
  list: (): Promise<PersonStatus[]> =>
    apiFetch<{ success: boolean; data: PersonStatus[] }>('/exceptions/people').then((r) => r.data),
  person: (userId: string): Promise<PersonAttentionDetail> =>
    apiFetch<{ success: boolean; data: PersonAttentionDetail }>(`/exceptions/people/${encodeURIComponent(userId)}`).then((r) => r.data),
  remind: (userIds: string[]): Promise<RemindResult> =>
    apiFetch<{ success: boolean; data: RemindResult }>('/exceptions/people/remind', { method: 'POST', body: JSON.stringify({ userIds }) }).then((r) => r.data),
  heatmap: (from: string, to: string, filter: { departmentId?: string; storeId?: string } = {}): Promise<FillHeatmap> => {
    const path = withFilter('/exceptions/heatmap', filter);
    const sep = path.includes('?') ? '&' : '?';
    return apiFetch<{ success: boolean; data: FillHeatmap }>(`${path}${sep}from=${from}&to=${to}`).then((r) => r.data);
  },
  fillTotals: (from: string, to: string, filter: { departmentId?: string; storeId?: string } = {}): Promise<FillTotals> => {
    const path = withFilter('/exceptions/heatmap/totals', filter);
    const sep = path.includes('?') ? '&' : '?';
    return apiFetch<{ success: boolean; data: FillTotals }>(`${path}${sep}from=${from}&to=${to}`).then((r) => r.data);
  },
  approvals: (from: string, to: string): Promise<TeamApprovals> =>
    apiFetch<{ success: boolean; data: TeamApprovals }>(`/exceptions/approvals?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then((r) => r.data),
  actionPoints: (): Promise<ActionPoints> =>
    apiFetch<{ success: boolean; data: ActionPoints }>('/exceptions/action-points').then((r) => r.data),
  approvalDays: (from: string, to: string): Promise<ApprovalDay[]> =>
    apiFetch<{ success: boolean; data: ApprovalDay[] }>(`/exceptions/approvals/daily?from=${from}&to=${to}`).then((r) => r.data),
};
