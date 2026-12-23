import { cn } from '@/lib/utils';
import { Skeleton } from '../../../../components';
import { useStatCountFormat } from '../../../../lib/statCount';
import { StatusPhoneStrip } from '../../../dashboard/StatusPhoneStrip';
import { doneTone, plainTone, type StatusPhoneItem } from '../../../dashboard/statusPhoneItems';
import type { StatusFilter } from './listOptions';

const ITEMS: readonly (StatusPhoneItem<StatusFilter> & { help: string })[] = [
  { key: 'all', label: 'All', tone: plainTone, help: 'Every checklist' },
  { key: 'active', label: 'Active', tone: doneTone, help: 'Running on schedule' },
  { key: 'draft', label: 'Draft', tone: plainTone, help: 'Nobody added yet' },
  { key: 'paused', label: 'Paused', tone: plainTone, help: 'Switched off for now' },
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
  const label = 'Checklists by status';
  return (
    <div>
      <StatusPhoneStrip label={label} items={ITEMS} counts={counts} isLoading={isLoading || isError} active={active} onToggle={toggle} />
      <div role="group" aria-label={label} className="hidden grid-cols-4 gap-2 sm:grid">
        {ITEMS.map(({ key, label: name, tone, help }) => (
          <button
            key={key}
            type="button"
            aria-pressed={active === key}
            aria-label={isError ? `${name}, couldn't load. Press to try again` : isLoading ? name : `${name}, ${formatCount(counts[key])}`}
            title={isError ? "Couldn't load. Press to try again." : help}
            onClick={isError ? onRetry : () => toggle(key)}
            className={cn(
              'flex min-h-10 min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 outline-none pointer-coarse:min-h-11',
              'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]',
              active === key ? 'border-primary-500/45 bg-primary-500/10' : 'border-border bg-surface hover:border-border-hover hover:bg-surface-hover',
            )}
          >
            <span className="truncate text-sm font-display font-semibold text-text-secondary">{name}</span>
            {isLoading ? <Skeleton className="h-5 w-7" /> : <span className={cn('t-card font-display font-bold tabular-nums', isError ? 'text-text-light' : tone(counts[key]))}>{isError ? '-' : formatCount(counts[key])}</span>}
          </button>
        ))}
      </div>
    </div>
  );
};
