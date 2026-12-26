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

export interface ReviewQuestions {
  /** Every question in the checklist's own order, so number 1 always comes first. */
  ordered: ChecklistInstanceItem[];
  /** The ones a reviewer has to look into, in the same order. */
  toCheck: ChecklistInstanceItem[];
}

export const reviewQuestions = (items: readonly ChecklistInstanceItem[]): ReviewQuestions => {
  const ordered = [...items].sort((a, b) => a.order - b.order);
  return { ordered, toCheck: ordered.filter((item) => !isPlainAnswer(item)) };
};
