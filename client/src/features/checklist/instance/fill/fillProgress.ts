import type { ChecklistInstance, ChecklistInstanceItem } from '../../../../api/checklistInstances';
import { itemFlags } from '../reviewFlags';

export interface FillProgress {
  done: number;
  total: number;
  left: number;
  overdue: boolean;
  people: { done: number; total: number } | null;
  photosMissing: PhotosMissing;
}

export interface PhotosMissing {
  count: number;
  firstId: string | null;
}

export const photosMissingOf = (items: readonly ChecklistInstanceItem[]): PhotosMissing => {
  let count = 0;
  let firstId: string | null = null;
  for (const item of items) {
    if (!item.isDone) continue;
    const flags = itemFlags(item);
    if (flags.waived) continue;
    if (!flags.missingPhotos) continue;
    count += 1;
    if (firstId === null) firstId = item.id;
  }
  return { count, firstId };
};

/** Photos a fully or partly answered run still owes before it can be submitted. None once it is handed in. */
export const photosOwed = (run: Pick<ChecklistInstance, 'verificationStatus' | 'items'>): number =>
  (run.verificationStatus === 'NOT_SUBMITTED' || run.verificationStatus === 'REJECTED' ? photosMissingOf(run.items).count : 0);

export const auditPeopleProgress = (items: ChecklistInstanceItem[]): FillProgress['people'] => {
  const audits = items.filter((i) => i.itemType === 'AUDIT' && !i.isNotApplicable);
  if (!audits.length) return null;
  let done = 0;
  let total = 0;
  for (const item of audits) {
    for (const s of item.submissions) {
      total += 1;
      if (s.isDone || s.isNotApplicable) done += 1;
    }
  }
  return total > 0 ? { done, total } : null;
};
