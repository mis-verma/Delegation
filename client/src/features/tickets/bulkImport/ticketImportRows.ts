import type { Priority } from '../../../api/ticket';
import type { TicketBulkImportApplyRow, TicketBulkImportMatchedRow } from '../../../api/ticketBulkImport';
import type { MatchConfidence } from '../../../api/matchConfidence';

export type TicketReviewRow = {
  rowIndex: number;
  raw: TicketBulkImportMatchedRow['raw'];
  title: string;
  description: string;
  assigneeId: string;
  assigneeConfidence: MatchConfidence;
  departmentId: string;
  departmentConfidence: MatchConfidence;
  storeId: string;
  storeConfidence: MatchConfidence;
  categoryId: string;
  categoryConfidence: MatchConfidence;
  subcategoryId: string;
  subcategoryConfidence: MatchConfidence;
  priority: Priority;
  tatHours: string;
  tatHoursInvalid: boolean;
  tagIds: string[];
  unmatchedLabelNames: string[];
  excluded: boolean;
};

export const toReviewRow = (r: TicketBulkImportMatchedRow): TicketReviewRow => ({
  rowIndex: r.rowIndex,
  raw: r.raw,
  title: r.raw.title,
  description: r.raw.description ?? '',
  assigneeId: r.assigneeId ?? '',
  assigneeConfidence: r.assigneeMatchConfidence,
  departmentId: r.departmentId ?? '',
  departmentConfidence: r.departmentMatchConfidence,
  storeId: r.storeId ?? '',
  storeConfidence: r.storeMatchConfidence,
  categoryId: r.categoryId ?? '',
  categoryConfidence: r.categoryMatchConfidence,
  subcategoryId: r.subcategoryId ?? '',
  subcategoryConfidence: r.subcategoryMatchConfidence,
  priority: r.priority,
  tatHours: r.tatHours != null ? String(r.tatHours) : '',
  tatHoursInvalid: r.tatHoursInvalid,
  tagIds: r.tagIds,
  unmatchedLabelNames: r.unmatchedLabelNames,
  excluded: false,
});

export type TicketRoute = 'auto' | 'manual' | 'none';

/** A category routes the ticket by itself; a team or person is a manual choice. */
export const routeOf = (r: Pick<TicketReviewRow, 'categoryId' | 'departmentId' | 'assigneeId'>): TicketRoute => {
  if (r.categoryId) return 'auto';
  return r.departmentId || r.assigneeId ? 'manual' : 'none';
};

const MAX_TAT_HOURS = 24 * 90;

export const isTatBad = (r: Pick<TicketReviewRow, 'tatHours' | 'tatHoursInvalid'>) =>
  r.tatHoursInvalid || (!!r.tatHours.trim() && !(Number(r.tatHours) > 0 && Number(r.tatHours) <= MAX_TAT_HOURS));

export const isRowResolved = (r: TicketReviewRow, needsSubcategory: (categoryId: string) => boolean) =>
  !!r.title.trim()
  && !!r.description.trim()
  && (!r.raw.assigneeName || !!r.assigneeId)
  && (!r.raw.departmentName || !!r.departmentId)
  && (!r.raw.storeName || !!r.storeId)
  && (!r.raw.categoryName || !!r.categoryId)
  && (!r.categoryId || !needsSubcategory(r.categoryId) || !!r.subcategoryId)
  && routeOf(r) !== 'none'
  && !isTatBad(r);

export const toApplyRow = (r: TicketReviewRow): TicketBulkImportApplyRow => ({
  rowIndex: r.rowIndex,
  title: r.title.trim(),
  description: r.description.trim(),
  assigneeId: r.assigneeId || undefined,
  priority: r.priority,
  departmentId: r.departmentId || undefined,
  storeId: r.storeId || undefined,
  categoryId: r.categoryId || undefined,
  subcategoryId: r.subcategoryId || undefined,
  tatHours: r.tatHours.trim() ? Number(r.tatHours) : undefined,
  tagIds: r.tagIds.length ? r.tagIds : undefined,
});
