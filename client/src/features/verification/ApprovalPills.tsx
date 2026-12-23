import { memo } from 'react';
import { cn } from '@/lib/utils';
import type { ApprovalCounts } from './useChecklistQueue';

export type ApprovalPill = keyof ApprovalCounts;

const PILLS: readonly { key: ApprovalPill; label: string; short?: string; help: string }[] = [
  { key: 'waiting', label: 'All', help: 'Every checklist waiting for you' },
  { key: 'attention', label: 'Needs a look', short: 'Flagged', help: 'Failed checks, missing or weak photos' },
  { key: 'old', label: 'Over a day', short: '1 day+', help: 'Waiting more than 24 hours' },
];

interface ApprovalPillsProps {
  counts: ApprovalCounts | null;
  active: ApprovalPill | null;
  onPick: (pill: ApprovalPill) => void;
}

/** The queue's counts, each one tap away from showing only those runs. */
export const ApprovalPills = memo(function ApprovalPills({ counts, active, onPick }: ApprovalPillsProps) {
  return (
    <div role="group" aria-label="Show" className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar">
      {PILLS.map(({ key, label, short, help }) => {
        const on = key === active;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            title={help}
            onClick={() => onPick(key)}
            className={cn(
              'flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 t-meta font-display font-semibold outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 pointer-coarse:h-11 motion-reduce:transition-none [-webkit-tap-highlight-color:transparent]',
              on ? 'border-primary-700 bg-primary-700 text-white dark:border-primary-600 dark:bg-primary-600' : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:text-text',
            )}
          >
            {short ? <><span className="sm:hidden" aria-hidden>{short}</span><span className="max-sm:sr-only">{label}</span></> : label}
            <span className={cn('tabular-nums', !on && 'text-text-muted')}>{counts ? counts[key] : '–'}</span>
          </button>
        );
      })}
    </div>
  );
});
