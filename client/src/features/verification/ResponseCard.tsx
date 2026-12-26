import { memo } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ResponseState } from './approvalBoard';
import { FULL_DATE, TIME_ONLY, parseAt } from './decisionDisplay';
import { scoreOf } from './runFacts';
import { ScoreRing } from './ScoreRing';
import { groupOf, type ChecklistRow } from './verificationModel';

const STATE_LOOK: Record<ResponseState, { label: string; tone: string }> = {
  approved: { label: 'Approved', tone: 'text-success' },
  sent_back: { label: 'Sent back', tone: 'text-danger' },
  with_head: { label: 'With head', tone: 'text-gold-deep dark:text-gold' },
  with_pc: { label: 'With PC', tone: 'text-gold-deep dark:text-gold' },
};

interface ResponseCardProps {
  row: ChecklistRow;
  heading: string;
  state: ResponseState;
}

/** A response this person has nothing left to decide on: its date, who sent it, and what became of it. */
export const ResponseCard = memo(function ResponseCard({ row, heading, state }: ResponseCardProps) {
  const { instance, assigneeNames } = row;
  const { label, tone } = STATE_LOOK[state];
  const sentAt = instance.submittedAt ? parseAt(instance.submittedAt) : null;
  const decidedBy = state === 'approved' || state === 'sent_back' ? instance.verifiedByName : null;
  const facts = [instance.submittedByName ?? assigneeNames[0] ?? 'Unassigned', sentAt && TIME_ONLY.format(sentAt)].filter(Boolean).join(' · ');
  return (
    <li className="relative flex min-w-0 items-center gap-3 border-t border-border/50 p-3 transition-colors duration-150 ease-out pointer-fine:hover:bg-surface-hover/60 md:rounded-2xl md:border md:border-border/60 md:bg-surface pointer-fine:md:hover:border-border-hover pointer-fine:md:hover:bg-surface [contain-intrinsic-size:auto_3.75rem] [content-visibility:auto]">
      <ScoreRing percent={Math.round(scoreOf(row.risk))} group={groupOf(row)} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link
          viewTransition
          to={`/checklists/${row.id}`}
          className="truncate t-card font-display font-semibold text-text outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500/40 md:after:rounded-2xl"
        >
          {heading}
        </Link>
        <span className="truncate t-meta text-text-muted" title={sentAt ? FULL_DATE.format(sentAt) : undefined}>{facts}</span>
        <span className="truncate t-meta font-display">
          <span className={cn('font-semibold', tone)}>{label}</span>
          {decidedBy && <span className="text-text-muted"> by {decidedBy}</span>}
        </span>
      </div>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-text-muted" />
    </li>
  );
});
