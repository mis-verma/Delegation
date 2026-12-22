import { memo, useRef, useState, type TouchEvent } from 'react';
import { stageLabel } from '../checklist/approvalStage';
import { Check, ChevronDown, Clock3, CornerUpLeft, Send } from 'lucide-react';
import { Button } from '../../components';
import { cn } from '@/lib/utils';
import { WORK_CARD_TITLE_CLASS, WORK_META_CLASS, WORK_NUMBER_CLASS, WorkPill, workNumber } from '../../components/workCard';
import { haptic } from '../../lib/haptics';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../checklist/checklistDisplay';
import { RiskChips } from './RiskChips';
import { ComplianceMeter } from './ComplianceMeter';
import { QuestionPreview } from './QuestionPreview';
import { formatWaiting, type ChecklistRow } from './verificationModel';
import { useSharedNow } from '../../lib/useSharedNow';

const SWIPE_TRIGGER_PX = 96;
const SWIPE_LOCK_PX = 12;

export const ROW_SURFACE = 'relative flex flex-col gap-2.5 p-3 sm:p-4 rounded-xl border bg-surface transition-[border-color,background-color] duration-150';
export const ROW_TITLE = 't-card font-display text-text leading-snug line-clamp-2';
export const ROW_META = 'flex flex-wrap items-center gap-x-2 gap-y-0.5 t-meta font-display text-text-muted';
export const ROW_LINK = 'inline-flex h-8 pointer-coarse:h-11 w-fit items-center gap-1 rounded-md t-meta font-display font-semibold text-primary-600 dark:text-primary-300 cursor-pointer outline-none transition-colors duration-150 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40';

export const WaitingTag = ({ label, title, tone = 'normal' }: { label: string; title: string; tone?: 'normal' | 'slow' | 'late' }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center gap-1 t-meta font-display font-semibold tabular-nums',
      tone === 'late' ? 'text-danger' : tone === 'slow' ? 'text-warning' : 'text-text-muted',
    )}
    title={title}
  >
    <Clock3 className="size-3" aria-hidden="true" />
    <span className="sr-only">{title}</span>
    <span aria-hidden="true">{label}</span>
  </span>
);

export const DecisionButtons = ({ onSendBack, onApprove, approveLabel = 'Approve', className }: { onSendBack: () => void; onApprove: () => void; approveLabel?: string; className?: string }) => (
  <div className={cn('flex flex-wrap items-center justify-end gap-2', className)}>
    <Button
      size="sm"
      variant="outline"
      className="h-11 px-4 t-meta border-danger/30 text-danger hover:bg-danger/10 hover:border-danger/50 hover:text-danger"
      onClick={onSendBack}
    >
      <CornerUpLeft size={14} aria-hidden />
      Send back
    </Button>
    <Button size="sm" className="h-11 px-4 t-meta bg-success-strong text-white hover:bg-success-strong/90 hover:text-white" onClick={onApprove}>
      <Check size={14} aria-hidden />
      {approveLabel}
    </Button>
  </div>
);

/** The card's waiting time as a pill: grey under a day, amber to three days, red after. */
const LiveWaitingPill = memo(function LiveWaitingPill({ since }: { since: number }) {
  const now = useSharedNow();
  const waiting = formatWaiting(since, now);
  const days = (now - since) / 86_400_000;
  return (
    <span className="ml-auto flex shrink-0" title={`Waiting ${waiting}`}>
      <WorkPill label={`Waiting ${waiting}`} tone={days >= 3 ? 'urgent' : days >= 1 ? 'warning' : 'neutral'} />
    </span>
  );
});

interface ChecklistQueueRowProps {
  row: ChecklistRow;
  active: boolean;
  showDepartment?: boolean;
  showDate?: boolean;
  inlineActions?: 'below-lg' | 'always';
  /** Position in its section, shown as the card number. */
  index?: number;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
  onSendBackItem?: (id: string, itemId: string) => void;
}

export const ChecklistQueueRow = memo(function ChecklistQueueRow({
  row, active, showDepartment = true, showDate = false, inlineActions = 'below-lg', index, onOpen, onApprove, onSendBack, onSendBackItem,
}: ChecklistQueueRowProps) {
  const { id, instance, risk } = row;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const approveHintRef = useRef<HTMLDivElement>(null);
  const sendBackHintRef = useRef<HTMLDivElement>(null);
  const gesture = useRef({ x: 0, y: 0, dx: 0, axis: null as 'x' | 'y' | null });
  const [showQuestions, setShowQuestions] = useState(false);
  const { user } = useAuth();

  const paint = (dx: number) => {
    const surface = surfaceRef.current;
    if (surface) surface.style.transform = dx ? `translateX(${dx}px)` : '';
    if (approveHintRef.current) approveHintRef.current.style.opacity = dx > 0 ? String(Math.min(1, dx / SWIPE_TRIGGER_PX)) : '0';
    if (sendBackHintRef.current) sendBackHintRef.current.style.opacity = dx < 0 ? String(Math.min(1, -dx / SWIPE_TRIGGER_PX)) : '0';
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1 || (inlineActions === 'below-lg' && window.matchMedia('(min-width: 1024px)').matches)) return;
    const t = e.touches[0];
    gesture.current = { x: t.clientX, y: t.clientY, dx: 0, axis: null };
  };

  const onTouchMove = (e: TouchEvent) => {
    const g = gesture.current;
    const t = e.touches[0];
    const dx = t.clientX - g.x;
    const dy = t.clientY - g.y;
    if (g.axis === null && (Math.abs(dx) > SWIPE_LOCK_PX || Math.abs(dy) > SWIPE_LOCK_PX)) {
      g.axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y';
    }
    if (g.axis !== 'x') return;
    g.dx = dx;
    paint(dx);
  };

  const onTouchEnd = () => {
    const { axis, dx } = gesture.current;
    gesture.current = { x: 0, y: 0, dx: 0, axis: null };
    if (axis !== 'x') return;
    paint(0);
    if (dx >= SWIPE_TRIGGER_PX) onApprove(id);
    else if (dx <= -SWIPE_TRIGGER_PX) onSendBack(id);
  };

  const lgHidden = inlineActions === 'below-lg' ? 'lg:hidden' : '';
  const stage = stageLabel(instance);
  const submitted = instance.submittedAt
    ? `${instance.submittedByName ? `Submitted by ${instance.submittedByName}` : 'Submitted'} · ${formatDateTime(instance.submittedAt)}${stage ? ` · ${stage}` : ''}`
    : `Not submitted yet${row.assigneeNames.length ? ` · ${row.assigneeNames.slice(0, 2).join(', ')}${row.assigneeNames.length > 2 ? ` +${row.assigneeNames.length - 2}` : ''}` : ''}`;

  const meta = [row.storeName, showDepartment ? row.deptName : null, showDate ? row.periodText : null].filter(Boolean).join(' • ');

  return (
    <li className="relative rounded-2xl">
      <div ref={approveHintRef} aria-hidden className={cn('absolute inset-0 flex items-center justify-start gap-2 pl-4 rounded-2xl bg-success/15 text-success t-meta font-display font-semibold opacity-0', lgHidden)}>
        <Check size={16} /> Approve
      </div>
      <div ref={sendBackHintRef} aria-hidden className={cn('absolute inset-0 flex items-center justify-end gap-2 pr-4 rounded-2xl bg-danger/15 text-danger t-meta font-display font-semibold opacity-0', lgHidden)}>
        Send back <CornerUpLeft size={16} />
      </div>

      <div
        ref={surfaceRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        className={cn(
          'relative flex flex-col gap-3 rounded-2xl border bg-surface p-4 touch-pan-y transition-colors duration-200 ease-out',
          active
            ? 'border-primary-500/60'
            : risk.criticalFailed > 0
              ? 'border-danger/40 pointer-fine:hover:border-danger/60'
              : 'border-border/60 pointer-fine:hover:border-primary-500/40',
        )}
      >
        <button
          type="button"
          data-queue-row={id}
          aria-current={active ? 'true' : undefined}
          onClick={() => onOpen(id)}
          className="flex min-w-0 flex-col gap-2 rounded-lg text-left outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]"
        >
          <span className="flex min-w-0 items-center gap-2">
            {index !== undefined && <span className={WORK_NUMBER_CLASS}>{workNumber(index)}</span>}
            <LiveWaitingPill since={row.waitingSince} />
          </span>
          <span className={WORK_CARD_TITLE_CLASS}>{instance.title}</span>
          {meta && <span className={WORK_META_CLASS} title={meta}>{meta}</span>}
          <span className={cn('flex min-w-0 items-center gap-1.5 t-meta font-medium', instance.submittedAt ? 'text-text-secondary' : 'text-text-light')}>
            <Send size={12} aria-hidden className="shrink-0" />
            <span className="line-clamp-2">{submitted}</span>
          </span>
        </button>

        <ComplianceMeter risk={risk} compact />

        <RiskChips risk={risk} hideCompliance soft />

        {instance.items.length > 0 && (
          <button
            type="button"
            aria-expanded={showQuestions}
            onClick={() => setShowQuestions((v) => !v)}
            className={ROW_LINK}
          >
            <ChevronDown size={16} aria-hidden className={cn('transition-transform duration-150', showQuestions && 'rotate-180')} />
            {showQuestions ? 'Hide questions' : `Show ${instance.items.length} ${instance.items.length === 1 ? 'question' : 'questions'}`}
          </button>
        )}

        {showQuestions && (
          <div className="border-t border-border/50 pt-3">
            <QuestionPreview
              items={instance.items}
              canRaiseTicket={!!user && !instance.assigneeIds.includes(user.id)}
              onSendBackItem={onSendBackItem ? (itemId) => onSendBackItem(id, itemId) : undefined}
            />
          </div>
        )}

        {inlineActions && (
          <div role="group" aria-label={`Actions for ${instance.title}`} className={cn('grid grid-cols-2 items-center gap-2 border-t border-border/50 pt-3 sm:flex sm:justify-end', lgHidden)}>
            <Button
              variant="outline"
              onClick={() => { haptic('tap'); onSendBack(id); }}
              className="h-11 gap-1.5 border-danger/30 font-display text-danger transition-all duration-200 ease-out hover:border-danger/50 hover:bg-danger/10 hover:text-danger"
            >
              <CornerUpLeft size={16} aria-hidden="true" />
              Send back
            </Button>
            <Button
              onClick={() => { haptic('tap'); onApprove(id); }}
              className="h-11 gap-1.5 bg-success-strong font-display text-white transition-all duration-200 ease-out hover:bg-success-strong/90 hover:text-white"
            >
              <Check size={16} aria-hidden="true" />
              Approve
            </Button>
          </div>
        )}
      </div>
    </li>
  );
});
