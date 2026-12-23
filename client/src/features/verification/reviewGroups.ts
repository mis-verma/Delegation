import { itemFlags } from '../checklist/instance/reviewFlags';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

const SHORT_TYPES: ReadonlySet<ChecklistInstanceItem['itemType']> = new Set([
  'STANDARD', 'YES_NO', 'PASS_FAIL', 'RATING', 'NUMBER_ENTRY', 'MULTIPLE_CHOICE', 'DROPDOWN', 'DATE_TIME',
]);

/** An answer that reads in one line and has nothing to look into: no problem, no photo, no note, no ticket. */
export const isPlainAnswer = (item: ChecklistInstanceItem): boolean => {
  if (!SHORT_TYPES.has(item.itemType) || (!item.isDone && !item.isNotApplicable)) return false;
  if ((item.images ?? []).length > 0 || item.remarks || item.conditionalReasonValue || item.reviewRemark || item.sendBackNote || item.reviewTicketId) return false;
  const flags = itemFlags(item);
  return !flags.needsLook && !flags.waived;
};

export interface ReviewGroups {
  /** Problems first, then photos and longer answers, each in the checklist's own order. */
  toCheck: ChecklistInstanceItem[];
  plain: ChecklistInstanceItem[];
}

export const reviewGroups = (items: readonly ChecklistInstanceItem[]): ReviewGroups => {
  const ordered = [...items].sort((a, b) => a.order - b.order);
  const problems: ChecklistInstanceItem[] = [];
  const rest: ChecklistInstanceItem[] = [];
  const plain: ChecklistInstanceItem[] = [];
  for (const item of ordered) {
    if (isPlainAnswer(item)) plain.push(item);
    else if (itemFlags(item).needsLook || (!item.isDone && !item.isNotApplicable)) problems.push(item);
    else rest.push(item);
  }
  return { toCheck: [...problems, ...rest], plain };
};
