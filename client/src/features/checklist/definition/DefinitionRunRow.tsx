import { memo } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { useSharedNow } from '../../../lib/useSharedNow';
import { formatDate, formatPeriodSpan, getInstanceView, type InstanceView } from '../checklistDisplay';
import { isFinishedOnMarks } from '../pointsScore';
import type { ChecklistInstance } from '../../../api/checklistInstances';

type Tone = 'good' | 'info' | 'warn' | 'bad' | 'muted';

const TONE_TEXT: Record<Tone, string> = {
  good: 'text-success',
  info: 'text-primary-700 dark:text-primary-300',
  warn: 'text-warning',
  bad: 'text-danger',
  muted: 'text-text-muted',
};

const TONE_BAR: Record<Tone, string> = {
  good: 'bg-success',
  info: 'bg-primary-500',
  warn: 'bg-warning',
  bad: 'bg-danger',
  muted: 'bg-text-light',
};

// First match wins: one status per run, so a row never carries two chips that say the same thing.
const STATE_RULES: readonly { when: (v: InstanceView, run: ChecklistInstance) => boolean; label: (v: InstanceView) => string; tone: Tone }[] = [
  { when: (v) => v.closed, label: () => 'Missed', tone: 'bad' },
  { when: (_v, r) => isFinishedOnMarks(r), label: () => 'Submitted', tone: 'good' },
  { when: (v, r) => v.isComplete && r.verificationStatus === 'APPROVED', label: () => 'Approved', tone: 'good' },
  { when: (v, r) => v.isComplete && r.verificationStatus === 'PENDING_APPROVAL', label: () => 'Waiting for approval', tone: 'info' },
  { when: (_v, r) => r.verificationStatus === 'REJECTED', label: () => 'Sent back', tone: 'warn' },
  { when: (v) => v.isComplete, label: () => 'Ready to submit', tone: 'info' },
  { when: (v) => v.inLateWindow, label: (v) => (v.lateUntil ? `Late, until ${v.lateUntil}` : 'Late'), tone: 'bad' },
  { when: (v) => v.overdue, label: () => 'Overdue', tone: 'bad' },
  { when: (v) => !!v.opensOn, label: (v) => `Opens ${v.opensOn}`, tone: 'muted' },
  { when: (v) => v.done > 0, label: () => 'In progress', tone: 'info' },
  { when: () => true, label: () => 'Not started', tone: 'muted' },
];

const metaOf = (v: InstanceView, run: ChecklistInstance, storeName: string | undefined) => [
  storeName ? formatDate(run.periodStart) : null,
  v.closedAt ? `Closed ${v.closedAt}` : !v.isComplete && v.deadlineTime ? `Due ${v.deadlineTime}` : null,
  v.doneLate ? 'Done late' : null,
].filter(Boolean).join(' · ');

interface DefinitionRunRowProps {
  instance: ChecklistInstance;
  /** Set when the checklist runs in several stores: the store becomes the row title. */
  storeName?: string;
}

/** One run on a checklist's own page: title, one status word, a meta line and a progress bar. Text only. */
export const DefinitionRunRow = memo(function DefinitionRunRow({ instance, storeName }: DefinitionRunRowProps) {
  const now = useSharedNow();
  const view = getInstanceView(instance, now);
  const rule = STATE_RULES.find((r) => r.when(view, instance))!;
  const meta = metaOf(view, instance, storeName);
  const pct = view.total ? Math.round((view.done / view.total) * 100) : 0;
  return (
    <Link
      to={`/checklists/${instance.id}`}
      viewTransition
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 rounded-xl border bg-surface p-3 outline-none',
        'transition-[border-color,transform] duration-150 ease-out hover:border-border-hover active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40',
        rule.tone === 'bad' ? 'border-danger/40' : 'border-border',
      )}
    >
      <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{storeName || formatPeriodSpan(instance)}</span>
      <span className={cn('text-right t-meta font-semibold', TONE_TEXT[rule.tone])}>{rule.label(view)}</span>
      <span className="truncate t-meta text-text-muted">{meta || ' '}</span>
      <span className="text-right t-meta font-semibold tabular-nums text-text-secondary">{view.done}/{view.total}</span>
      <span className="col-span-2 h-1 overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
        <span className={cn('block h-full rounded-full', TONE_BAR[rule.tone])} style={{ width: `${pct}%` }} />
      </span>
    </Link>
  );
});
