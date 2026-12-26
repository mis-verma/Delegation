import type { ApprovalBoardEntry, ApprovalCounts } from '../../api/checklistInstances';
import type { ResponseState } from './responseState';

/** How far back the cards and their responses count. Each step is one tap of "Show older". */
export const RANGE_STEPS = [30, 90, 365] as const;

export type RangeDays = (typeof RANGE_STEPS)[number];

export const rangeFrom = (value: string | null): RangeDays => RANGE_STEPS.find((days) => String(days) === value) ?? RANGE_STEPS[0];

export const nextRange = (days: RangeDays): RangeDays | undefined => RANGE_STEPS[RANGE_STEPS.indexOf(days) + 1];

export const rangeText = (days: RangeDays): string => (days === 365 ? 'Last 12 months' : `Last ${days} days`);

/** One checklist, with an entry for each store that sent it in. */
export interface ApprovalGroup extends ApprovalCounts {
  key: string;
  name: string;
  latestDay: string;
  /** Most waiting first, then by store. */
  stores: ApprovalBoardEntry[];
}

export const entryKey = ({ definitionId, storeId }: Pick<ApprovalBoardEntry, 'definitionId' | 'storeId'>): string => `${definitionId}|${storeId}`;

const nameKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

const sumOf = (stores: readonly ApprovalBoardEntry[], count: keyof ApprovalCounts): number => stores.reduce((sum, entry) => sum + entry[count], 0);

const groupOfStores = (stores: ApprovalBoardEntry[]): ApprovalGroup => ({
  key: entryKey(stores[0]),
  name: stores[0].name,
  latestDay: stores.reduce((latest, entry) => (entry.latestDay > latest ? entry.latestDay : latest), stores[0].latestDay),
  total: sumOf(stores, 'total'),
  pending: sumOf(stores, 'pending'),
  approved: sumOf(stores, 'approved'),
  sentBack: sumOf(stores, 'sentBack'),
  stores,
});

/** Checklists of the same name at different stores are one group. Two of the same name at one store are different checklists, so they stay apart. */
export const boardGroups = (entries: readonly ApprovalBoardEntry[], search = '', storeId: string | null = null): ApprovalGroup[] => {
  const needle = search.trim().toLowerCase();
  const byName = new Map<string, ApprovalBoardEntry[][]>();
  const matching = entries
    .filter((entry) => (!storeId || entry.storeId === storeId) && (!needle || `${entry.name} ${entry.storeName}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.definitionId.localeCompare(b.definitionId));
  for (const entry of matching) {
    const key = nameKey(entry.name);
    const sameName = byName.get(key) ?? [];
    const group = sameName.find((stores) => stores.every((other) => other.storeId !== entry.storeId));
    if (group) group.push(entry);
    else sameName.push([entry]);
    byName.set(key, sameName);
  }
  return [...byName.values()].flat()
    .map((stores) => groupOfStores(stores.sort((a, b) => b.pending - a.pending || a.storeName.localeCompare(b.storeName))))
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));
};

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
