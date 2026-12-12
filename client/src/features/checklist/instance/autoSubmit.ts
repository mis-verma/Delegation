import type { ChecklistInstanceItem } from '../../../api/checklistInstances';

/** Matches the server's auto-submit job: a fully answered run goes in this long after its last answer. */
export const AUTO_SUBMIT_HOURS = 2;
const HOUR_MS = 3_600_000;

/** When a fully answered, unsubmitted run will be handed in by itself, or null when nothing has been answered. */
export const autoSubmitAtOf = (items: readonly Pick<ChecklistInstanceItem, 'completedAt'>[]): number | null => {
  const last = items.reduce((latest, item) => Math.max(latest, item.completedAt ? Date.parse(item.completedAt) : 0), 0);
  return last > 0 ? last + AUTO_SUBMIT_HOURS * HOUR_MS : null;
};
