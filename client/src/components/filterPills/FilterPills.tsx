import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FilterPill<K extends string> {
  key: K;
  label: string;
  /** Shorter wording for phones. */
  short?: string;
  help?: string;
  icon: LucideIcon;
  /** Fill of the round icon, and of the whole button once it is chosen. */
  tone: string;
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

const PILL =
  'flex min-w-0 cursor-pointer items-center justify-center rounded-lg border px-1 t-meta font-display font-semibold outline-none transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/50 focus-visible:ring-offset-1 focus-visible:ring-offset-background motion-reduce:transition-none max-sm:min-h-12 max-sm:flex-col max-sm:gap-0.5 sm:h-9 sm:gap-1.5 sm:pl-2 sm:pr-3 sm:pointer-coarse:h-11 [-webkit-tap-highlight-color:transparent]';

/** One tap shows only that kind. Same family as a priority button: a round icon at rest, solid in its own colour when chosen. On a phone they share the row, the count, or the icon when there is no count, over its label. */
export const FilterPills = <K extends string>({ label: groupLabel, pills, active, onPick, className }: FilterPillsProps<K>) => (
  <div role="group" aria-label={groupLabel} className={cn('flex min-w-0 items-center gap-1.5 max-sm:w-full max-sm:*:min-w-fit max-sm:*:flex-1 sm:gap-2', className)}>
    {pills.map(({ key, label, short = label, help, icon: Icon, tone, count }) => {
      const on = key === active;
      return (
        <button
          key={key}
          type="button"
          aria-pressed={on}
          aria-label={count == null ? label : `${label} ${count}`}
          title={help}
          onClick={() => onPick(key)}
          className={cn(PILL, on ? ['border-transparent text-white', tone] : 'border-border/60 bg-surface text-text hover:border-border-hover')}
        >
          <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', count !== undefined && 'max-sm:hidden', on ? 'bg-white/25' : tone)} aria-hidden>
            <Icon className="size-3" />
          </span>
          <span className="max-w-full truncate">
            <span className="sm:hidden">{short}</span>
            <span className="max-sm:hidden">{label}</span>
          </span>
          {count !== undefined && <span className={cn('font-bold tabular-nums max-sm:order-first max-sm:t-card max-sm:font-bold', !on && 'sm:text-text-muted')}>{count ?? '–'}</span>}
        </button>
      );
    })}
  </div>
);
