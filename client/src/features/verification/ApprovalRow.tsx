import { memo } from 'react';
import { Check, CornerUpLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptic } from '../../lib/haptics';
import { useSharedNow } from '../../lib/useSharedNow';
import { stageNote } from '../checklist/approvalStage';
import { ScoreRing } from './ScoreRing';
import { issueLabel, scoreOf, waitedFor } from './runFacts';
import { DAY_MS, groupOf, type ChecklistRow, type QueueGroup } from './verificationModel';

const LATE_AFTER_MS = 3 * DAY_MS;

const ISSUE_TONE: Record<QueueGroup, string> = {
  critical: 'text-danger',
  attention: 'text-gold-deep dark:text-gold',
  ready: 'text-success',
};

const ACTION = 'flex size-9 pointer-coarse:size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border outline-none transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-95 focus-visible:ring-2 focus-visible:ring-primary-500/40 motion-reduce:transition-none [-webkit-tap-highlight-color:transparent]';

const Waited = ({ since }: { since: number }) => {
  const now = useSharedNow();
  const waited = waitedFor(since, now);
  return (
    <span title={`Waiting ${waited}`} className={cn('shrink-0 tabular-nums lg:text-right', now - since >= LATE_AFTER_MS ? 'font-semibold text-danger' : 'text-text-muted')}>
      <span className="sr-only">Waiting </span>{waited}
    </span>
  );
};

interface ApprovalRowProps {
  row: ChecklistRow;
  active: boolean;
  /** Just decided: the row folds away before it is taken out of the list. */
  leaving: boolean;
  showDepartment: boolean;
  showStore: boolean;
  showPeriod: boolean;
  showStage: boolean;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
}

/** One run waiting for approval: its score, who sent it, what is wrong, and the two decisions. */
export const ApprovalRow = memo(function ApprovalRow({ row, active, leaving, showDepartment, showStore, showPeriod, showStage, onOpen, onApprove, onSendBack }: ApprovalRowProps) {
  const { id, instance, risk } = row;
  const group = groupOf(row);
  const stage = showStage ? stageNote(instance) : null;
  const facts = [
    instance.submittedByName ?? row.assigneeNames[0] ?? 'Unassigned',
    showDepartment && row.deptName,
    showStore && row.storeName,
    (showPeriod || row.multiDay) && row.periodText,
  ].filter(Boolean).join(' · ');

  return (
    <li
      inert={leaving}
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none [contain-intrinsic-size:auto_5rem] [content-visibility:auto]',
        leaving ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]',
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={cn('flex items-center gap-2 border-t border-border/50 pr-2 transition-colors duration-150 ease-out sm:pr-3', active ? 'bg-primary-500/8' : 'pointer-fine:hover:bg-surface-hover/60')}>
          <button
            type="button"
            data-queue-row={id}
            aria-current={active ? 'true' : undefined}
            onClick={() => onOpen(id)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 sm:pl-4 lg:pr-3 [-webkit-tap-highlight-color:transparent]"
          >
            <ScoreRing percent={Math.round(scoreOf(risk))} group={group} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:grid lg:grid-cols-[minmax(0,1fr)_12rem_7.5rem_3rem] lg:items-center lg:gap-4">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="line-clamp-2 t-card font-display font-semibold text-text">{instance.title}</span>
                <span className="truncate t-meta text-text-muted" title={facts}>{facts}</span>
              </span>
              <span className="flex min-w-0 items-center gap-x-2 t-meta font-display lg:contents">
                <span className={cn('min-w-0 truncate font-semibold', ISSUE_TONE[group])}>{issueLabel(risk) ?? 'No issues'}</span>
                <span className="shrink-0 text-text-muted empty:hidden max-[359px]:hidden lg:empty:block">{stage}</span>
                <Waited since={row.waitingSince} />
              </span>
            </span>
          </button>

          <button
            type="button"
            title="Send back"
            aria-label={`Send back ${instance.title}`}
            onClick={() => onSendBack(id)}
            className={cn(ACTION, 'border-transparent text-text-muted hover:bg-danger/10 hover:text-danger max-sm:hidden')}
          >
            <CornerUpLeft size={16} aria-hidden />
          </button>
          <button
            type="button"
            title="Approve"
            aria-label={`Approve ${instance.title}`}
            onClick={() => { haptic('tap'); onApprove(id); }}
            className={cn(
              ACTION,
              group === 'ready'
                ? 'border-transparent bg-success-strong text-white hover:bg-success-strong/90'
                : 'border-border bg-surface text-success hover:border-success/50 hover:bg-success/10',
            )}
          >
            <Check size={18} strokeWidth={2.5} aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
});
