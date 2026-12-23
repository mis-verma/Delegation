import { memo } from 'react';
import { cn } from '@/lib/utils';
import type { QueueGroup } from './verificationModel';

const RADIUS = 19;
const LENGTH = 2 * Math.PI * RADIUS;

const TONE: Record<QueueGroup, string> = {
  critical: 'text-danger',
  attention: 'text-gold-deep dark:text-gold',
  ready: 'text-success',
};

/** A run's score as a ring. The colour says whether the run is safe to approve, not how high the score is. */
export const ScoreRing = memo(function ScoreRing({ percent, group }: { percent: number; group: QueueGroup }) {
  return (
    <span className={cn('relative flex size-11 shrink-0 items-center justify-center', TONE[group])}>
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r={RADIUS} fill="none" strokeWidth="3" className="stroke-border/70" />
        {percent > 0 && (
          <circle cx="22" cy="22" r={RADIUS} fill="none" strokeWidth="3" strokeLinecap="round" stroke="currentColor" strokeDasharray={`${(percent / 100) * LENGTH} ${LENGTH}`} />
        )}
      </svg>
      <span className="t-meta font-display font-bold tabular-nums">{percent}<span className="sr-only">%</span></span>
    </span>
  );
});
