import { cn } from '@/lib/utils';
import { Skeleton } from '../../../../components';
import { useStatCountFormat } from '../../../../lib/statCount';
import type { StatusFilter } from './listOptions';

const ITEMS: readonly { key: StatusFilter; label: string; help: string }[] = [
  { key: 'all', label: 'All', help: 'Every checklist' },
  { key: 'active', label: 'Active', help: 'Running on schedule' },
  { key: 'draft', label: 'Draft', help: 'Nobody added yet' },
  { key: 'paused', label: 'Paused', help: 'Switched off for now' },
];

interface ChecklistStatusFiguresProps {
  counts: Record<StatusFilter, number>;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  active: StatusFilter;
  onChange: (status: StatusFilter) => void;
}

/** How many checklists are in each state, in one slim row. Pressing one shows only those; pressing it again shows all. */
export const ChecklistStatusFigures = ({ counts, isLoading, isError, onRetry, active, onChange }: ChecklistStatusFiguresProps) => {
  const formatCount = useStatCountFormat();
  const toggle = (key: StatusFilter) => onChange(key === active ? 'all' : key);
  return (
    <div role="group" aria-label="Checklists by status" className="grid grid-cols-4 gap-1.5 sm:gap-2">
      {ITEMS.map(({ key, label, help }) => (
        <button
          key={key}
          type="button"
          aria-pressed={active === key}
          aria-label={isError ? `${label}, couldn't load. Press to try again` : isLoading ? label : `${label}, ${formatCount(counts[key])}`}
          title={isError ? "Couldn't load. Press to try again." : help}
          onClick={isError ? onRetry : () => toggle(key)}
          className={cn(
            'flex min-h-14 min-w-0 cursor-pointer flex-col-reverse items-center justify-center gap-0.5 rounded-xl border px-1 outline-none',
            'sm:min-h-10 sm:flex-row sm:justify-between sm:gap-2 sm:px-3 sm:pointer-coarse:min-h-11',
            'transition-[background-color,border-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]',
            active === key ? 'border-primary-500/45 bg-primary-500/10' : 'border-border bg-surface hover:border-border-hover hover:bg-surface-hover',
          )}
        >
          <span className="max-w-full truncate t-meta font-display font-semibold text-text-secondary sm:text-sm">{label}</span>
          {isLoading ? (
            <Skeleton className="h-6 w-8 sm:h-5 sm:w-7" />
          ) : (
            <span className={cn('t-stat font-display font-bold tabular-nums sm:t-card', isError ? 'text-text-light' : key === 'active' ? 'text-success' : 'text-text')}>
              {isError ? '-' : formatCount(counts[key])}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};
