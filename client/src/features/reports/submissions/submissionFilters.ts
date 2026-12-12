import { checklistReportApi, type ChecklistSubmissionRow, type ChecklistSubmissionsParams, type SubmissionPersonRole, type SubmissionStatusFilter } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { isStatusFilter } from './submissionFormat';

/** `checklist=all` lists every checklist's runs; no `checklist` at all shows the finder. */
export const ALL_CHECKLISTS = 'all';

export type SubmissionFilters = Omit<ChecklistSubmissionsParams, 'page' | 'limit'>;

/** URL keys for one person's runs; separate from the finder's own `role` and `freq`. */
export const PERSON_PARAMS = ['person', 'personName', 'personRole', 'recurrence'] as const;

const asPersonRole = (v: string | null): SubmissionPersonRole | undefined => (v === 'fills' || v === 'reviews' ? v : undefined);
const asRecurrence = (v: string | null): ChecklistRecurrence | undefined => (RECURRENCE_ORDER.includes(v as ChecklistRecurrence) ? (v as ChecklistRecurrence) : undefined);

export const readSubmissionFilters = (params: URLSearchParams): SubmissionFilters & { checklist: string | null; personName: string | null } => {
  const checklist = params.get('checklist');
  const status = params.get('status');
  const personId = params.get('person') || undefined;
  return {
    checklist,
    personName: personId ? params.get('personName') : null,
    definitionId: checklist && checklist !== ALL_CHECKLISTS ? checklist : undefined,
    storeIds: params.get('stores')?.split(',').filter(Boolean) ?? [],
    personId,
    personRole: personId ? asPersonRole(params.get('personRole')) : undefined,
    recurrence: asRecurrence(params.get('recurrence')),
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    status: (isStatusFilter(status) ? status : 'submitted') as SubmissionStatusFilter,
  };
};

/** Every run one person filled or reviewed, across every checklist, as list or print URL params. */
export const personSearch = (person: { id: string; name: string }, role?: SubmissionPersonRole, recurrence?: ChecklistRecurrence | null) => {
  const next = new URLSearchParams({ checklist: ALL_CHECKLISTS, person: person.id, personName: person.name });
  if (role) next.set('personRole', role);
  if (recurrence) next.set('recurrence', recurrence);
  return next;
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
