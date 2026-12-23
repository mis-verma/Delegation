import type { ChecklistInstance, ChecklistInstanceItem } from '../../../api/checklistInstances';
import { formatCountdown, formatDueShort, formatTimeOnly, getInstanceView, instanceDeadline, isNotOpenYet, orgDayKey } from '../../checklist/checklistDisplay';
import { answerVerdict } from '../../checklist/checklistCompliance';

const DAY_MS = 86_400_000;

/** The day a run belongs to in the By person grid: the one its deadline falls on, even when that is the next morning. */
const dueDayOf = (run: ChecklistInstance): string => orgDayKey(instanceDeadline(run) - 1000);

const lastDayOf = (run: ChecklistInstance): string => new Date(Date.parse(run.periodEnd) - DAY_MS).toISOString().slice(0, 10);

/** A run that covers a whole exhibition shows on each of its days. */
const spans = (run: ChecklistInstance, date: string): boolean => {
  const start = run.periodStart.slice(0, 10);
  const last = lastDayOf(run);
  return last > start && start <= date && date <= last;
};

export const runsOnDay = (runs: readonly ChecklistInstance[], date: string, by: 'due' | 'start'): ChecklistInstance[] =>
  runs.filter((r) => r.recurrence !== 'ONE_TIME' && (spans(r, date) || (by === 'due' ? dueDayOf(r) : r.periodStart.slice(0, 10)) === date));

export type AnswerMark = 'ok' | 'bad' | 'blank';

export const markOf = (item: ChecklistInstanceItem): AnswerMark => {
  if (!item.isDone && !item.isNotApplicable) return 'blank';
  return answerVerdict(item) === 'bad' ? 'bad' : 'ok';
};

export type RunFacts = {
  filled: boolean;
  untouched: boolean;
  counts: Record<AnswerMark, number>;
  /** When it was due and what happened, in one line. */
  timing: string;
  /** The same in a few words, for a list of many. */
  short: string;
  timingTone: 'good' | 'late' | 'missed' | 'plain';
};

export const runFactsOf = (run: ChecklistInstance, now: number): RunFacts => {
  const view = getInstanceView(run, now);
  const counts: Record<AnswerMark, number> = { ok: 0, bad: 0, blank: 0 };
  for (const item of run.items) counts[markOf(item)] += 1;
  const deadline = instanceDeadline(run);
  const doneAt = run.completedFirstAt ?? run.submittedAt;
  const untouched = run.items.length > 0 && counts.blank === run.items.length;
  const due = formatDueShort(run) ?? 'end of day';
  const base = { filled: view.isComplete, untouched, counts };
  const at = doneAt ? formatTimeOnly(doneAt) : null;
  const progress = untouched ? 'Not started' : 'Not finished';
  if (view.isComplete) {
    if (view.doneLate && doneAt) {
      const late = `${formatCountdown(new Date(doneAt).getTime() - deadline)} late`;
      return { ...base, timing: `Filled ${late}, was due by ${due}`, short: `Filled ${late}`, timingTone: 'late' };
    }
    return { ...base, timing: at ? `Filled at ${at}, due by ${due}` : 'Filled on time', short: at ? `Filled at ${at}` : 'Filled on time', timingTone: 'good' };
  }
  if (isNotOpenYet(view)) return { ...base, timing: `Opens ${view.opensOn}`, short: `Opens ${view.opensOn}`, timingTone: 'plain' };
  if (view.inLateWindow) return { ...base, timing: `Was due by ${due}. Can still be filled late${view.lateUntil ? ` until ${view.lateUntil}` : ''}`, short: `${progress}, can still be filled late`, timingTone: 'missed' };
  if (deadline <= now) return { ...base, timing: `Was due by ${due}`, short: progress, timingTone: 'missed' };
  return { ...base, timing: `Due by ${due}, ${formatCountdown(deadline - now)} left`, short: `${progress}, ${formatCountdown(deadline - now)} left`, timingTone: 'plain' };
};

const ORDER: Record<AnswerMark, number> = { bad: 0, blank: 1, ok: 2 };

/** What needs a look first, then the rest, each in checklist order. */
export const itemsByNeed = (items: readonly ChecklistInstanceItem[]): ChecklistInstanceItem[] =>
  [...items].sort((a, b) => ORDER[markOf(a)] - ORDER[markOf(b)] || a.order - b.order);

/** Unfilled runs first, the emptiest on top. */
export const runsByNeed = (runs: readonly ChecklistInstance[]): ChecklistInstance[] => {
  const share = (r: ChecklistInstance) => (r.items.length ? r.items.filter((i) => i.isDone || i.isNotApplicable).length / r.items.length : 0);
  return [...runs].sort((a, b) => share(a) - share(b) || a.title.localeCompare(b.title));
};
