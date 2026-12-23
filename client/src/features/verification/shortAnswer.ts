import { answerText } from '../checklist/instance/answerText';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

/** The answer on its own, for rows that show it beside the question: "Yes", "4 of 5", "N/A". */
export const shortAnswer = (item: ChecklistInstanceItem): string => {
  if (item.isNotApplicable) return 'N/A';
  if (!item.isDone) return 'Not done';
  return answerText(item)?.replace(/^(Answered:?|Entered|Picked|Rated)\s+/, '') || 'Done';
};
