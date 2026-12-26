import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { answerVerdict, runScores, type RunScores } from '../../checklist/checklistCompliance';
import { itemPoints, totalPoints, type PointsTally } from '../../checklist/pointsScore';

export type ItemOutcome = 'compliant' | 'not_compliant' | 'na' | 'waived' | 'answered' | 'open';

/** An audit question is compliant when its final answer took every mark. */
const auditVerdict = (item: ChecklistInstanceItem) => {
  const points = item.isDone ? itemPoints(item) : null;
  return points && (points.earned === points.max ? 'good' : 'bad');
};

export const itemOutcome = (item: ChecklistInstanceItem, audit = false): ItemOutcome => {
  if (item.isNotApplicable) return 'na';
  if (item.waivedAt) return 'waived';
  const verdict = audit ? auditVerdict(item) : answerVerdict(item);
  if (verdict === 'good') return 'compliant';
  if (verdict === 'bad') return 'not_compliant';
  return item.isDone ? 'answered' : 'open';
};

const OUTCOME_LABEL: Record<ItemOutcome, string> = {
  compliant: 'Compliant',
  not_compliant: 'Not compliant',
  na: 'N/A',
  waived: 'Waived',
  answered: 'Answered',
  open: 'Not answered',
};

/** An audit speaks of marks, everything else of compliance. */
export const outcomeLabel = (outcome: ItemOutcome, audit: boolean): string => {
  if (audit && outcome === 'compliant') return 'Got marks';
  if (audit && outcome === 'not_compliant') return 'Marks cut';
  return OUTCOME_LABEL[outcome];
};

export interface ReportTally {
  questions: number;
  answered: number;
  compliant: number;
  notCompliant: number;
  notApplicable: number;
  scores: RunScores;
  points: PointsTally;
}

export interface ReportSection extends ReportTally {
  key: string;
  label: string;
  items: ChecklistInstanceItem[];
}

const tally = (items: ChecklistInstanceItem[], audit: boolean): ReportTally => {
  const outcomes = items.map((item) => itemOutcome(item, audit));
  return {
    questions: items.length,
    answered: items.filter((i) => i.isDone || i.isNotApplicable).length,
    compliant: outcomes.filter((o) => o === 'compliant').length,
    notCompliant: outcomes.filter((o) => o === 'not_compliant').length,
    notApplicable: outcomes.filter((o) => o === 'na').length,
    scores: runScores(items),
    points: totalPoints(items),
  };
};

const sectionLabel = (item: Pick<ChecklistInstanceItem, 'floor' | 'section'>) =>
  [item.floor, item.section].filter((part): part is string => !!part?.trim()).join(' › ') || 'General';

/** Groups questions in the order they appear, so the report reads like the checklist itself. */
export const buildReport = (items: readonly ChecklistInstanceItem[], audit = false): { total: ReportTally; sections: ReportSection[] } => {
  const ordered = [...items].sort((a, b) => a.order - b.order);
  const groups = new Map<string, ChecklistInstanceItem[]>();
  for (const item of ordered) {
    const key = `${item.floor ?? ''}\u0000${item.section ?? ''}`;
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  const sections = [...groups.entries()].map(([key, list]) => ({ key, label: sectionLabel(list[0]), items: list, ...tally(list, audit) }));
  return { total: tally(ordered, audit), sections };
};

/** When the first question was answered: the closest thing a run has to a start time. */
export const startedAtOf = (items: readonly Pick<ChecklistInstanceItem, 'completedAt'>[]): string | null =>
  items.reduce<string | null>((first, i) => (i.completedAt && (!first || i.completedAt < first) ? i.completedAt : first), null);
