import { memo } from 'react';
import { Link } from 'react-router';
import { RotateCcw } from 'lucide-react';
import { ApprovalStatusChip, Button } from '../../components';
import type { ChecklistDecision } from './useChecklistDecisions';
import { FULL_DATE, TIME_ONLY, parseAt, sentBackLabelOf } from './decisionDisplay';

interface DecisionCardProps {
  decision: ChecklistDecision;
  canReopen: boolean;
  reopening: boolean;
  onReopen: (decision: ChecklistDecision) => void;
}

/** One decision: what was decided, on which checklist, by whom, when, and why. The whole card opens the checklist. */
export const DecisionCard = memo(function DecisionCard({ decision, canReopen, reopening, onReopen }: DecisionCardProps) {
  const { title, storeName, note, isLatest } = decision;
  const approved = decision.action === 'APPROVE';
  const at = parseAt(decision.at);
  const who = decision.actorName?.trim() || 'Unknown';

  return (
    <li className="relative flex min-w-0 gap-3 border-t border-border/50 p-3 transition-colors duration-150 ease-out pointer-fine:hover:bg-surface-hover/60 md:rounded-2xl md:border md:border-border/60 md:bg-surface pointer-fine:md:hover:border-border-hover pointer-fine:md:hover:bg-surface [contain-intrinsic-size:auto_6rem] [content-visibility:auto]">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <Link
            viewTransition
            to={`/checklists/${decision.instanceId}`}
            className="line-clamp-2 min-w-0 break-words t-card font-display font-semibold text-text outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500/40 md:after:rounded-2xl"
          >
            {title}
          </Link>
          {at && <time dateTime={at.toISOString()} title={FULL_DATE.format(at)} className="shrink-0 t-meta tabular-nums text-text-muted">{TIME_ONLY.format(at)}</time>}
        </div>

        <span className="truncate t-meta text-text-muted">{[who, storeName].filter(Boolean).join(' · ')}</span>

        {note && <p title={note} className="line-clamp-2 break-words t-meta text-text-secondary">{note}</p>}

        <div className="mt-auto flex min-w-0 items-center justify-between gap-2 t-meta font-display">
          <span className="flex min-w-0 items-center gap-2">
            <ApprovalStatusChip status={approved ? 'APPROVED' : 'SENT_BACK'} label={sentBackLabelOf(decision) ?? (approved ? 'Approved' : 'Sent back')} />
            {!isLatest && <span title="A newer decision on this checklist replaced this one" className="truncate text-text-muted">Replaced</span>}
          </span>
          {canReopen && (
            <Button size="sm" variant="ghost" className="relative z-1 -my-1.5 shrink-0 pointer-coarse:h-11" aria-label={`Reopen ${title}`} isLoading={reopening} onClick={() => onReopen(decision)}>
              {!reopening && <RotateCcw size={16} aria-hidden />}
              Reopen
            </Button>
          )}
        </div>
      </div>
    </li>
  );
});
