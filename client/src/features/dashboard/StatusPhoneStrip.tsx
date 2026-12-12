import { cn } from '@/lib/utils';
import { Skeleton } from '../../components/skeleton';
import { useStatCountFormat } from '../../lib/statCount';
import type { StatusPhoneItem } from './statusPhoneItems';

interface StatusPhoneStripProps<K extends string> {
  items: readonly StatusPhoneItem<K>[];
  counts: Record<K, number>;
  active: K | null;
  onToggle: (key: K) => void;
  isLoading?: boolean;
  label: string;
}

const COLS: Readonly<Record<number, string>> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };

/** The one-row figure strip phones get on Delegation and Checklists; the full cards take over from 640px up. */
export const StatusPhoneStrip = <K extends string>({ items, counts, active, onToggle, isLoading = false, label }: StatusPhoneStripProps<K>) => {
  const formatCount = useStatCountFormat();
  return (
    <div role="group" aria-label={label} className={cn('grid gap-1 rounded-2xl border border-border/60 bg-surface p-1 sm:hidden', COLS[items.length] ?? 'grid-cols-4')}>
      {items.map(({ key, label: itemLabel, tone, labelTone = 'text-text-secondary' }) => (
        <button
          key={key}
          type="button"
          aria-pressed={active === key}
          aria-label={`${itemLabel}, ${counts[key]}`}
          onClick={() => onToggle(key)}
          className={cn(
            'flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 outline-none transition-[background-color,box-shadow] duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 active:bg-surface-hover disabled:cursor-default disabled:opacity-60 [-webkit-tap-highlight-color:transparent]',
            active === key && 'bg-primary-500/10 ring-1 ring-inset ring-primary-500/30 hover:bg-primary-500/15',
          )}
        >
          {isLoading ? <Skeleton className="h-6 w-8 rounded-md" /> : <span className={cn('t-stat font-display tabular-nums', tone(counts[key]))}>{formatCount(counts[key])}</span>}
          <span className={cn('max-w-full text-center t-meta font-display font-semibold leading-tight', labelTone)}>{itemLabel}</span>
        </button>
      ))}
    </div>
  );
};

