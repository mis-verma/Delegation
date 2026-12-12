import { checklistReportApi, type ChecklistSubmissionRow, type ChecklistSubmissionsParams, type SubmissionStatusFilter } from '../../../api/checklistReports';
import { isStatusFilter } from './submissionFormat';

/** `checklist=all` lists every checklist's runs; no `checklist` at all shows the finder. */
export const ALL_CHECKLISTS = 'all';

export type SubmissionFilters = Omit<ChecklistSubmissionsParams, 'page' | 'limit'>;

export const readSubmissionFilters = (params: URLSearchParams): SubmissionFilters & { checklist: string | null } => {
  const checklist = params.get('checklist');
  const status = params.get('status');
  return {
    checklist,
    definitionId: checklist && checklist !== ALL_CHECKLISTS ? checklist : undefined,
    storeIds: params.get('stores')?.split(',').filter(Boolean) ?? [],
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    status: (isStatusFilter(status) ? status : 'submitted') as SubmissionStatusFilter,
  };
};

const FETCH_ALL_PAGE = 500;

/** Every row behind the current filters, page by page, for a download or a print. */
export const fetchAllSubmissions = async (filters: SubmissionFilters) => {
  const rows: ChecklistSubmissionRow[] = [];
  for (let page = 1; ; page += 1) {
    const chunk = await checklistReportApi.submissions({ ...filters, page, limit: FETCH_ALL_PAGE });
    rows.push(...chunk.rows);
    if (rows.length >= chunk.total || chunk.rows.length === 0) return { rows, from: chunk.from, to: chunk.to };
  }
};
