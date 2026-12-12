import { apiFetch } from './http';
import { authApi } from './auth';
import { tokenStore } from '../lib/tokenStore';
import { downloadBlob } from '../lib/exportTable';
import type { ChecklistRecurrence } from './checklistDefinitions';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5050';

export type ChecklistReportGrouping = 'person' | 'department' | 'both';
export type ChecklistReportFormat = 'xlsx' | 'csv';

export interface ChecklistReportParams {
  from: string;
  to: string;
  storeId?: string;
  departmentId?: string;
  groupBy: ChecklistReportGrouping;
}

export interface ChecklistReportMetrics {
  assigned: number;
  completed: number;
  due?: number;
  open?: number;
  completionPct: number | null;
  onTime: number;
  onTimePct: number | null;
  onTimeOfFinishedPct?: number | null;
  metDeadlinePct?: number | null;
  missed: number;
  submitted: number;
  approved: number;
  sentBack: number;
  questionsDone: number;
  notApplicable: number;
  answersChecked: number;
  compliancePct: number | null;
  weightedGood?: number;
  weightedScored?: number;
}

export interface ChecklistReportPerson extends ChecklistReportMetrics {
  userId: string;
  name: string;
  role: string;
  department: string;
  store: string;
  status: 'Active' | 'Left';
}

export interface ChecklistReportDepartment extends ChecklistReportMetrics {
  departmentId: string | null;
  department: string;
  people: number;
}

export interface ChecklistReport {
  from: string;
  to: string;
  generatedAt: string;
  storeName: string | null;
  departmentName: string | null;
  departmentLocked: boolean;
  people: ChecklistReportPerson[];
  departments: ChecklistReportDepartment[];
  notes: string[];
}

export type PeriodRowKind = 'person' | 'checklist';
export type PeriodBucketKind = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface ChecklistPeriodParams {
  by: PeriodRowKind;
  bucket: PeriodBucketKind;
  from?: string;
  to?: string;
  storeId?: string;
  departmentId?: string;
}

export interface PeriodCell {
  itemsDue: number;
  itemsDone: number;
  completionPct: number | null;
  compliancePct: number | null;
  answersChecked: number;
  runsDue: number;
  runsDone: number;
  runsMissed: number;
  runsOpen: number;
  runsOnTime: number;
  metDeadlinePct: number | null;
  weightedGood: number;
  weightedScored: number;
}

export interface PeriodBucket {
  key: string;
  label: string;
  from: string;
  to: string;
}

export interface PeriodRow {
  id: string;
  name: string;
  detail: string;
  left: boolean;
  cells: Record<string, PeriodCell>;
  total: PeriodCell;
}

export interface ChecklistPeriodReport {
  by: PeriodRowKind;
  bucket: PeriodBucketKind;
  from: string;
  to: string;
  buckets: PeriodBucket[];
  rows: PeriodRow[];
  totals: { cells: Record<string, PeriodCell>; total: PeriodCell };
  departmentLocked: boolean;
  notes: string[];
}

export type SubmissionStatusFilter = 'submitted' | 'approved' | 'pending' | 'sent_back' | 'not_submitted' | 'all';

export type SubmissionPersonRole = 'fills' | 'reviews';

export interface ChecklistSubmissionsParams {
  definitionId?: string;
  storeIds?: string[];
  /** One person's runs across every checklist; `personRole` narrows to what they fill or review. */
  personId?: string;
  personRole?: SubmissionPersonRole;
  recurrence?: ChecklistRecurrence;
  from?: string;
  to?: string;
  status: SubmissionStatusFilter;
  page: number;
  limit?: number;
}

export interface ChecklistSubmissionRow {
  id: string;
  definitionId: string;
  title: string;
  recurrence: string;
  storeId: string;
  storeName: string;
  storeCode: string | null;
  periodStart: string;
  periodEnd: string;
  verificationStatus: 'NOT_SUBMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  sentBackAt: string | null;
  rejectionCount: number;
  submittedAt: string | null;
  submittedByName: string | null;
  startedAt: string | null;
  completedAt: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  totalQuestions: number;
  answered: number;
  notApplicable: number;
  scored: number;
  compliant: number;
  nonCompliant: number;
  compliancePct: number | null;
}

export interface ChecklistSubmissionsPage {
  rows: ChecklistSubmissionRow[];
  total: number;
  page: number;
  limit: number;
  from: string;
  to: string;
}

export interface SubmissionChecklistOption {
  id: string;
  title: string;
  recurrence: ChecklistRecurrence;
  runs: number;
  isActive: boolean;
  lastRunAt: string | null;
  storeCount: number;
  people: ChecklistPerson[];
}

export interface ChecklistPerson {
  id: string;
  name: string;
  role: 'assignee' | 'reviewer';
}

const buildQuery = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  return search.toString();
};

const toQuery = (params: ChecklistReportParams) =>
  buildQuery({ from: params.from, to: params.to, storeId: params.storeId, departmentId: params.departmentId, groupBy: params.groupBy });

const refreshAccessToken = (staleToken: string | null): Promise<string | null> => {
  const run = async () => {
    const latest = tokenStore.get();
    if (latest && latest !== staleToken) return latest;
    try {
      const { accessToken } = await authApi.refresh();
      tokenStore.set(accessToken);
      return accessToken;
    } catch {
      return null;
    }
  };
  return 'locks' in navigator ? navigator.locks.request('tm-auth-refresh', run) : run();
};

const parseFilename =(contentDisposition: string | null, fallback: string) =>
  contentDisposition?.match(/filename="([^"]+)"/)?.[1] ?? fallback;

export const checklistReportApi = {
  submissions: ({ storeIds, page, limit, ...rest }: ChecklistSubmissionsParams) =>
    apiFetch<{ success: boolean; data: ChecklistSubmissionsPage }>(
      `/checklist-reports/submissions?${buildQuery({ ...rest, storeIds: storeIds?.join(','), page: String(page), limit: limit ? String(limit) : undefined })}`,
    ).then((r) => r.data),

  submissionChecklists: () =>
    apiFetch<{ success: boolean; data: SubmissionChecklistOption[] }>('/checklist-reports/submissions/checklists').then((r) => r.data),

  periods: (params: ChecklistPeriodParams) =>
    apiFetch<{ success: boolean; data: ChecklistPeriodReport }>(`/checklist-reports/periods?${buildQuery({ ...params })}`).then((r) => r.data),

  preview: (params: ChecklistReportParams) =>
    apiFetch<{ success: boolean; data: ChecklistReport }>(`/checklist-reports/people?${toQuery(params)}`).then((r) => r.data),

  async download(params: ChecklistReportParams, format: ChecklistReportFormat) {
    const url = `${BASE}/checklist-reports/export?${toQuery(params)}&format=${format}`;
    const send = async (token: string | null) => {
      try {
        return await fetch(url, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
      } catch {
        throw new Error('Network error. Check your connection and try again.');
      }
    };

    const token = tokenStore.get();
    let res = await send(token);
    if (res.status === 401 && token) {
      const fresh = await refreshAccessToken(token);
      if (!fresh) throw new Error('Your session has expired. Sign in again, then download the report.');
      res = await send(fresh);
    }
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.message ?? 'Could not download the report');
    }
    const blob = await res.blob();
    downloadBlob(blob, parseFilename(res.headers.get('Content-Disposition'), `checklist-report-${params.from}_to_${params.to}.${format}`));
  },
};
