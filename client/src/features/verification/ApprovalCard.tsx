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

// An icon on a phone, where the row is one line. From md up the card has room to name the action.
const ACTION = 'flex size-9 pointer-coarse:size-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border t-meta font-display font-semibold outline-none transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-primary-500/40 md:w-auto md:flex-1 pointer-coarse:md:w-auto motion-reduce:transition-none [-webkit-tap-highlight-color:transparent]';

const Waited = ({ since }: { since: number }) => {
  const now = useSharedNow();
  const waited = waitedFor(since, now);
  return (
    <span title={`Waiting ${waited}`} className={cn('shrink-0 tabular-nums md:ml-auto', now - since >= LATE_AFTER_MS ? 'font-semibold text-danger' : 'text-text-muted')}>
      <span className="sr-only">Waiting </span>{waited}
    </span>
  );
};

interface ApprovalCardProps {
  row: ChecklistRow;
  /** Shown in place of the checklist's name, where every card is the same checklist. */
  heading?: string;
  active: boolean;
  /** Just decided: it folds away on a phone and fades on a wider screen before it is taken out of the list. */
  leaving: boolean;
  showDepartment: boolean;
  showStore: boolean;
  showPeriod: boolean;
  showStage: boolean;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
}

/** One run waiting for approval: its score, who sent it, what is wrong, and the two decisions. A row on phones, a card from md up. */
export const ApprovalCard = memo(function ApprovalCard({ row, heading, active, leaving, showDepartment, showStore, showPeriod, showStage, onOpen, onApprove, onSendBack }: ApprovalCardProps) {
  const { id, instance, risk } = row;
  const title = heading ?? instance.title;
  const group = groupOf(row);
  const stage = showStage ? stageNote(instance) : null;
  const facts = [
    instance.submittedByName ?? row.assigneeNames[0] ?? 'Unassigned',
    showDepartment && row.deptName,
    showStore && row.storeName,
    (showPeriod || (row.multiDay && !heading)) && row.periodText,
  ].filter(Boolean).join(' · ');

  return (
    <li
      inert={leaving}
      className={cn(
        'grid min-w-0 transition-[grid-template-rows,opacity,scale] duration-200 ease-out motion-reduce:transition-none [contain-intrinsic-size:auto_5rem] [content-visibility:auto] md:[contain-intrinsic-size:auto_9rem]',
        leaving ? 'grid-rows-[0fr] opacity-0 md:grid-rows-[1fr] md:scale-95' : 'grid-rows-[1fr]',
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={cn(
            'flex h-full items-center gap-2 border-t border-border/50 pr-2 transition-colors duration-150 ease-out md:flex-col md:items-stretch md:gap-0 md:rounded-2xl md:border md:bg-surface md:pr-0',
            active ? 'bg-primary-500/8 md:border-primary-500' : 'pointer-fine:hover:bg-surface-hover/60 md:border-border/60 pointer-fine:md:hover:border-border-hover pointer-fine:md:hover:bg-surface',
          )}
        >
          <button
            type="button"
            data-queue-row={id}
            aria-current={active ? 'true' : undefined}
            onClick={() => onOpen(id)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 md:items-start md:rounded-t-2xl md:p-3 [-webkit-tap-highlight-color:transparent]"
          >
            <ScoreRing percent={Math.round(scoreOf(risk))} group={group} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1">
              <span className="line-clamp-2 t-card font-display font-semibold text-text">{title}</span>
              <span className="truncate t-meta text-text-muted" title={facts}>{facts}</span>
              <span className="flex min-w-0 items-center gap-x-2 t-meta font-display">
                <span className={cn('min-w-0 truncate font-semibold', ISSUE_TONE[group])}>{issueLabel(risk) ?? 'No issues'}</span>
                {stage && <span className="shrink-0 text-text-muted max-[359px]:hidden">{stage}</span>}
                <Waited since={row.waitingSince} />
              </span>
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-2 md:px-3 md:pb-3">
            <button
              type="button"
              aria-label={`Send back ${title}`}
              onClick={() => onSendBack(id)}
              className={cn(ACTION, 'border-border bg-surface text-text-secondary hover:border-danger/40 hover:text-danger max-md:hidden')}
            >
              <CornerUpLeft size={16} aria-hidden />
              Send back
            </button>
            <button
              type="button"
              aria-label={`Approve ${title}`}
              onClick={() => { haptic('tap'); onApprove(id); }}
              className={cn(
                ACTION,
                group === 'ready'
                  ? 'border-transparent bg-success-strong text-white hover:bg-success-strong/90'
                  : 'border-border bg-surface text-success hover:border-success/50 hover:bg-success/10',
              )}
            >
              <Check size={16} aria-hidden />
              <span className="max-md:hidden">Approve</span>
            </button>
          </div>
        </div>
      </div>
    </li>
  );
});
