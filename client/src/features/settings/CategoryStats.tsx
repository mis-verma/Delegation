import { memo } from 'react';
import { cn } from '@/lib/utils';
import { Button, Skeleton } from '../../components';

export type CategoryStatKey = 'total' | 'active' | 'inactive' | 'headPicks';

export type CategoryStatCounts = Record<CategoryStatKey, number>;

const ITEMS: readonly { key: CategoryStatKey; label: string; help: string }[] = [
  { key: 'total', label: 'All', help: 'Show every category.' },
  { key: 'active', label: 'Active', help: 'Categories people can pick on a new ticket.' },
  { key: 'inactive', label: 'Inactive', help: 'Categories turned off for new tickets.' },
  { key: 'headPicks', label: 'Head picks', help: 'Active categories where the department head picks the person.' },
];

interface CategoryStatsProps {
  counts: CategoryStatCounts;
  active: CategoryStatKey | null;
  onToggle: (key: CategoryStatKey) => void;
  isLoading: boolean;
  error: boolean;
  onRetry: () => void;
}

export const CategoryStats = memo(({ counts, active, onToggle, isLoading, error, onRetry }: CategoryStatsProps) => {
  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-2 t-meta font-display font-medium text-text-muted" role="alert">
        Could not load the category counts.
        <Button variant="outline" size="sm" onClick={onRetry} className="min-h-11 sm:min-h-8">Retry</Button>
      </div>
    );
  }
  const selected = active ?? 'total';
  return (
    <div role="tablist" aria-label="Show categories" className="grid w-full grid-cols-2 gap-0.5 rounded-2xl border border-border/60 bg-surface-hover/50 p-0.5 sm:flex sm:w-fit sm:rounded-full">
      {ITEMS.map(({ key, label, help }) => {
        const on = selected === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            title={help}
            onClick={() => onToggle(key)}
            className={cn(
              'inline-flex min-h-11 min-w-0 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 t-meta font-display font-semibold outline-none transition-colors duration-200 ease-out cursor-pointer active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-8 sm:flex-none sm:pointer-coarse:min-h-11',
              on ? 'bg-surface text-text ring-1 ring-border/60' : 'text-text-muted hover:text-text',
            )}
          >
            <span className="truncate">{label}</span>
            {isLoading
              ? <Skeleton className="h-3.5 w-4" />
              : <span className={cn('min-w-5 rounded-full px-1.5 text-center tabular-nums', on ? 'bg-primary-500/10 text-primary-700 dark:text-primary-300' : 'bg-text/8')}>{counts[key]}</span>}
          </button>
        );
      })}
    </div>
  );
});
CategoryStats.displayName = 'CategoryStats';
