import type { ChecklistDecisionDay, ChecklistDecisionResult } from '../../api/checklistDecisions';

/** A month is written the way a day key starts: 2026-12. */
export const monthsBack = (today: string, count: number): string[] => {
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7));
};

export const monthRange = (month: string): { from: string; to: string } => {
  const [year, number] = month.split('-').map(Number);
  return { from: `${month}-01`, to: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) };
};

export const decidedCount = ({ approved, sentBack }: ChecklistDecisionDay, result?: ChecklistDecisionResult): number =>
  result === 'approved' ? approved : result === 'sent_back' ? sentBack : approved + sentBack;
