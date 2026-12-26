import type { ChecklistInstanceItem } from '../../../api/checklistInstances';

/** Matches the server's auto-submit job: a fully answered run goes in this long after its last answer or photo. */
export const AUTO_SUBMIT_HOURS = 2;
const HOUR_MS = 3_600_000;

/** When a fully answered, unsubmitted run will be handed in by itself, or null when nothing has been answered. */
export const autoSubmitAtOf = (items: readonly (Pick<ChecklistInstanceItem, 'completedAt'> & { images?: readonly { createdAt: string }[] })[]): number | null => {
  const answered = items.reduce((latest, item) => Math.max(latest, item.completedAt ? Date.parse(item.completedAt) : 0), 0);
  if (answered === 0) return null;
  const last = items.reduce((latest, { images = [] }) => images.reduce((at, img) => Math.max(at, Date.parse(img.createdAt)), latest), answered);
  return last + AUTO_SUBMIT_HOURS * HOUR_MS;
};
