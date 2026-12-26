import type { ApprovalBoardEntry, ApprovalCounts } from '../../api/checklistInstances';

/** How far back the cards and their responses count. Each step is one tap of "Show older". */
export const RANGE_STEPS = [30, 90, 365] as const;

export type RangeDays = (typeof RANGE_STEPS)[number];

export const rangeFrom = (value: string | null): RangeDays => RANGE_STEPS.find((days) => String(days) === value) ?? RANGE_STEPS[0];

export const nextRange = (days: RangeDays): RangeDays | undefined => RANGE_STEPS[RANGE_STEPS.indexOf(days) + 1];

export const rangeText = (days: RangeDays): string => (days === 365 ? 'Last 12 months' : `Last ${days} days`);

/** The cards to show: what still waits comes first, most waiting on top, then the rest by name. */
export const boardCards = (entries: readonly ApprovalBoardEntry[], search: string, storeId: string | null): ApprovalBoardEntry[] => {
  const needle = search.trim().toLowerCase();
  return entries
    .filter((entry) => (!storeId || entry.storeId === storeId) && (!needle || `${entry.name} ${entry.storeName}`.toLowerCase().includes(needle)))
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name) || a.storeName.localeCompare(b.storeName));
};

/** What became of a response this viewer has nothing left to decide on. */
export type ResponseState = 'approved' | 'sent_back' | 'with_head' | 'with_pc';

/** The counts after decisions made on this page that are still being saved. */
export const countsAfter = (counts: ApprovalCounts, decided: readonly ResponseState[]): ApprovalCounts => {
  const approved = decided.filter((status) => status === 'approved').length;
  const sentBack = decided.filter((status) => status === 'sent_back').length;
  return {
    total: counts.total,
    pending: Math.max(0, counts.pending - decided.length),
    approved: counts.approved + approved,
    sentBack: counts.sentBack + sentBack,
  };
};

export const responsesPath = ({ definitionId, storeId }: Pick<ApprovalBoardEntry, 'definitionId' | 'storeId'>, days: RangeDays): string => {
  const query = new URLSearchParams({ store: storeId });
  if (days !== RANGE_STEPS[0]) query.set('days', String(days));
  return `/checklists/approvals/${definitionId}?${query}`;
};
