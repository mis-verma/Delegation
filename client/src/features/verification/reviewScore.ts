import { runScores, type RunScores } from '../checklist/checklistCompliance';
import { isPointsScored, scoresOf } from '../checklist/pointsScore';
import type { ChecklistInstance } from '../../api/checklistInstances';

export interface ReviewScores {
  now: RunScores;
  ifSentBack: RunScores | null;
}

/** An audit is marked on its final answers, so sending a question back costs it nothing. */
export const projectReviewScores = (run: Pick<ChecklistInstance, 'items' | 'scoringMode'>, picked: ReadonlySet<string>): ReviewScores => {
  const now = scoresOf(run);
  if (picked.size === 0 || isPointsScored(run)) return { now, ifSentBack: null };
  const projected = run.items.map((item) => (
    picked.has(item.id) ? { ...item, isNotApplicable: false, sendBackCount: item.sendBackCount + 1 } : item
  ));
  return { now, ifSentBack: runScores(projected) };
};
