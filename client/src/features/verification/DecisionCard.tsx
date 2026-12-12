import { memo } from 'react';
import { Link } from 'react-router';
import { Clock, History, ListChecks, MessageSquare, RotateCcw, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { timeAgo } from '@/lib/ticketProgress';
import { Button, ApprovalStatusChip } from '../../components';
import type { ChecklistDecision } from './useChecklistDecisions';
import {
  ACTION_CHIP,
  FULL_DATE,
  decidedByLabelOf,
  initialsOf,
  parseAt,
  sentBackLabelOf,
  statusKeyOf,
  whenLabelOf,
} from './decisionDisplay';

export interface DecisionItemProps {
  decision: ChecklistDecision;
  /** False when a newer decision on the same checklist replaced this one. */
  isLatest: boolean;
  canReopen: boolean;
  reopening: boolean;
  now: number;
  onReopen: (decision: ChecklistDecision) => void;
}

// One decision as a card: what was decided (accent + icon tile + chip), on which checklist, when,
// by whom, and why. Reopen is the only action, so it is the one button on the card.
export const DecisionCard = memo(function DecisionCard({ decision, isLatest, canReopen, reopening, now, onReopen }: DecisionItemProps) {
  const chip = ACTION_CHIP[decision.action];
  const Icon = chip.icon;
  const approved = decision.action === 'APPROVE';
  const at = parseAt(decision.at);
  const who = decision.actorName?.trim() || null;
  const sentBack = sentBackLabelOf(decision);

  return (
    <li
      className={cn(
        'relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-border/60 bg-surface p-3 pl-4 transition-colors duration-200 ease-out hover:border-border-hover sm:p-4 sm:pl-5',
        !isLatest && 'bg-surface-hover/40',
      )}
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', approved ? 'bg-success' : 'bg-alert', !isLatest && 'opacity-40')} />

      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl',
            approved ? 'bg-success/15 text-success' : 'bg-alert text-white',
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            to={`/checklists/${decision.instanceId}`}
            className="t-card font-display font-semibold leading-snug line-clamp-2 break-words text-text rounded-sm underline-offset-2 outline-none transition-colors duration-200 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            {decision.title}
          </Link>
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 t-meta text-text-muted">
            {decision.storeName && (
              <span className="flex min-w-0 items-center gap-1.5">
                <Store className="size-3 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{decision.storeName}</span>
              </span>
            )}
            {at && (
              <time dateTime={at.toISOString()} title={FULL_DATE.format(at)} className="flex shrink-0 items-center gap-1.5 tabular-nums">
                <Clock className="size-3" aria-hidden />
                {whenLabelOf(at, now)}
                <span className="text-text-light">· {timeAgo(decision.at, now)}</span>
              </time>
            )}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <ApprovalStatusChip status={statusKeyOf(decision.action)} label={chip.label} title={chip.label} />
        {sentBack && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-alert px-2 py-0.5 t-meta font-semibold text-white tabular-nums">
            <ListChecks className="size-3" aria-hidden />
            {sentBack}
          </span>
        )}
        {!isLatest && (
          <span
            title="A newer decision on this checklist replaced this one"
            className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2 py-0.5 t-meta font-semibold text-text-muted"
          >
            <History className="size-3" aria-hidden />
            Replaced
          </span>
        )}
      </div>

      {decision.note && (
        <p className="flex items-start gap-1.5 rounded-lg bg-surface-hover/70 px-3 py-2 t-meta text-text-secondary">
          <MessageSquare className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span className="min-w-0 line-clamp-3 break-words">{decision.note}</span>
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-500/15 t-meta font-display font-bold text-primary-700 dark:text-primary-300"
          >
            {who ? initialsOf(who) : '?'}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="t-meta text-text-muted">{decidedByLabelOf(decision.action)}</span>
            <span className="t-meta font-semibold break-words text-text">{who ?? 'Unknown'}</span>
          </span>
        </span>
        {canReopen && approved && (
          <Button
            size="sm"
            variant="outline"
            className="shrink-0 pointer-coarse:h-11"
            aria-label={`Reopen ${decision.title}`}
            isLoading={reopening}
            onClick={() => onReopen(decision)}
          >
            {!reopening && <RotateCcw size={14} aria-hidden />}
            Reopen
          </Button>
        )}
      </div>
    </li>
  );
});
