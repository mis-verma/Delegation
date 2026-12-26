import type { ChecklistCadence, ChecklistInstance } from '../../../api/checklistInstances';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';

// The questions-only view (an Admin/PC switch per person): one list of questions grouped by how often they repeat,
// with no checklist names. Questions keep their run and item order; nothing is re-sorted by answer.

export type QuestionGroupKey = ChecklistCadence | 'OTHER';

export interface QuestionRow {
  key: string;
  instanceId: string;
  itemId: string;
  label: string;
  answered: boolean;
  notApplicable: boolean;
  /** When the run this question belongs to closes, in ms. */
  deadline: number;
}

export interface QuestionGroup {
  key: QuestionGroupKey;
  label: string;
  rows: QuestionRow[];
  open: number;
}

const GROUP_ORDER: readonly QuestionGroupKey[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'OTHER'];
const GROUP_LABEL: Record<QuestionGroupKey, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  YEARLY: 'Yearly',
  OTHER: 'Other',
};

/** Same grouping as the server's cadence tabs: twice-weekly sits under Weekly, twice-monthly under Monthly. */
export const cadenceOf = (recurrence: ChecklistRecurrence): QuestionGroupKey => {
  switch (recurrence) {
    case 'DAILY': return 'DAILY';
    case 'WEEKLY':
    case 'TWICE_WEEKLY': return 'WEEKLY';
    case 'MONTHLY':
    case 'TWICE_MONTHLY': return 'MONTHLY';
    case 'QUARTERLY': return 'QUARTERLY';
    case 'YEARLY': return 'YEARLY';
    default: return 'OTHER';
  }
};

export const groupQuestions = (
  instances: readonly ChecklistInstance[],
  deadlineOf: (instance: ChecklistInstance) => number,
): QuestionGroup[] => {
  const byKey = new Map<QuestionGroupKey, QuestionRow[]>();
  for (const instance of instances) {
    const key = cadenceOf(instance.recurrence);
    const rows = byKey.get(key) ?? [];
    const deadline = deadlineOf(instance);
    for (const item of instance.items) {
      rows.push({
        key: `${instance.id}:${item.id}`,
        instanceId: instance.id,
        itemId: item.id,
        label: item.label,
        answered: item.isDone || item.isNotApplicable,
        notApplicable: item.isNotApplicable,
        deadline,
      });
    }
    byKey.set(key, rows);
  }
  return GROUP_ORDER
    .filter((key) => (byKey.get(key)?.length ?? 0) > 0)
    .map((key) => {
      const rows = byKey.get(key) ?? [];
      return { key, label: GROUP_LABEL[key], rows, open: rows.filter((r) => !r.answered).length };
    });
};

/** The link that opens a question's run scrolled to that question. */
export const questionHref = (row: Pick<QuestionRow, 'instanceId' | 'itemId'>) =>
  `/checklists/${row.instanceId}?question=${encodeURIComponent(row.itemId)}`;
