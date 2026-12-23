import { cn } from '@/lib/utils';

export interface FilterPill<K extends string> {
  key: K;
  label: string;
  /** Shorter wording for phones. */
  short?: string;
  help?: string;
  /** Null while loading. Left out for a pill that only filters. */
  count?: number | null;
}

interface FilterPillsProps<K extends string> {
  label: string;
  pills: readonly FilterPill<K>[];
  active: K | null;
  onPick: (key: K) => void;
  className?: string;
}

/** One tap shows only that kind. A pill can carry how many there are. */
export const FilterPills = <K extends string>({ label: groupLabel, pills, active, onPick, className }: FilterPillsProps<K>) => (
  <div role="group" aria-label={groupLabel} className={cn('flex min-w-0 items-center gap-2 overflow-x-auto no-scrollbar', className)}>
    {pills.map(({ key, label, short, help, count }) => {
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
          {count !== undefined && <span className={cn('tabular-nums', !on && 'text-text-muted')}>{count ?? '–'}</span>}
        </button>
      );
    })}
  </div>
);
