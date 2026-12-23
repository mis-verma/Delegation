import { memo } from 'react';
import { complianceToneClass } from '../checklist/checklistDisplay';
import type { ReviewScores } from './reviewScore';

interface ReviewProgressProps {
  scores: ReviewScores;
  picked: number;
  /** Questions with a problem, a photo or a longer answer. Plain good answers need no tick. */
  toCheck: number;
  checked: number;
}

/** How far the review has come and, once questions are picked, what sending them back does to the score. */
export const ReviewProgress = memo(function ReviewProgress({ scores, picked, toCheck, checked }: ReviewProgressProps) {
  const now = scores.now.compliance;
  const next = scores.ifSentBack?.compliance ?? null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="t-meta font-display font-semibold text-text-secondary tabular-nums" aria-live="polite">
        {picked > 0 ? `${picked} to send back` : toCheck === 0 ? 'Nothing needs a second look' : checked === toCheck ? 'All checked' : `${toCheck - checked} left to check`}
        {picked > 0 && now !== null && next !== null && next !== now && (
          <span className="font-medium text-text-muted"> · score <span className={complianceToneClass(now)}>{now}%</span> to <span className={complianceToneClass(next)}>{next}%</span></span>
        )}
      </p>
      {toCheck > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
          <div
            className="h-full w-full origin-left rounded-full bg-success transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${checked / toCheck})` }}
          />
        </div>
      )}
    </div>
  );
});
