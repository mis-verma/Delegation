import { AlertTriangle, CheckCheck, Clock3, Hourglass, ListChecks, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '../../components/skeleton';
import { STAT_FIGURE } from '../../components/statSurface';
import { useStatCountFormat } from '../../lib/statCount';

export type StatusKind = 'pending' | 'completed' | 'due' | 'late' | 'total';

/** Icon and colours for one card. Pass it to give a card its own look outside the five status kinds. */
export interface StatTone {
  icon: LucideIcon;
  /** The solid square the icon sits on. */
  tile: string;
  /** Border and wash once this card is the active filter. */
  selected: string;
}

export interface StatusFigureItem<K extends string> {
  key: K;
  kind: StatusKind;
  tone?: StatTone;
  label: string;
  short?: string;
  help: string;
  note?: string;
  /** Set false to show the note only from 640px up. Phones get the number alone. */
  noteOnPhone?: boolean;
  /** A figure to read among filter cards: it does not press. */
  fixed?: boolean;
}

interface StatusFigureStatsProps<K extends string> {
  items: readonly StatusFigureItem<K>[];
  counts: Record<K, number>;
  display?: Partial<Record<K, string>>;
  /** Turns a figure red. Without an entry, only a late card with a count is red. */
  alerts?: Partial<Record<K, boolean>>;
  /** Accepted so callers can pass a denominator; the cards show counts on their own. */
  total?: number;
  /** Phones get a tighter card: smaller icon, less padding, and the note only from 640px up. */
  phoneDense?: boolean;
  /** Phones get one row of icon, number and a short label stacked in each tile, instead of two rows of wide cards. */
  phoneCompact?: boolean;
  /** Phones drop the icon and set the number larger, so the label and figure are all that show. */
  phoneNoIcon?: boolean;
  active?: K | null;
  onToggle?: (key: K) => void;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  label: string;
}

type KindLook = StatTone;

/** One row per status, read once per card, so nothing here needs a branch. */
const LOOK: Readonly<Record<StatusKind, KindLook>> = {
  pending: { icon: Clock3, tile: 'bg-primary-600', selected: 'border-primary-500/45 bg-primary-500/[0.06]' },
  // Still inside its time is calm news, so it reads blue, not the red that warning is in this theme.
  due: { icon: Hourglass, tile: 'bg-vivid-sky', selected: 'border-vivid-sky/50 bg-vivid-sky/[0.07]' },
  late: { icon: AlertTriangle, tile: 'bg-danger', selected: 'border-danger/50 bg-danger/[0.06]' },
  completed: { icon: CheckCheck, tile: 'bg-success', selected: 'border-success/50 bg-success/[0.07]' },
  total: { icon: ListChecks, tile: 'bg-text-muted', selected: 'border-primary-500/45 bg-primary-500/[0.06]' },
};

const CARD = cn(
  'relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border border-border bg-surface p-2.5 text-left',
  'transition-[background-color,border-color] duration-150 ease-out sm:gap-3 sm:p-3.5',
);

const PHONE_CARD = 'max-lg:flex-col max-lg:justify-center max-lg:gap-1 max-sm:px-1 max-sm:py-2 sm:max-lg:px-2 sm:max-lg:py-2.5 max-lg:text-center';

const CARD_ACTION = 'cursor-pointer touch-manipulation outline-none hover:border-border-hover hover:bg-surface-hover active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40';


/** Five never divides into a phone's two columns, so the last one takes the spare half. */
const GRID: Readonly<Record<number, string>> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3 [&>:last-child]:max-sm:col-span-2',
  4: 'grid-cols-2 sm:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 [&>:last-child]:max-sm:col-span-2',
};

/** Compact tiles share one row on a phone. For two to four cards that is also the layout from 640px up. */
const COMPACT_GRID: Readonly<Record<number, string>> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };

const gridClass = (count: number, phoneCompact: boolean): string =>
  (phoneCompact ? COMPACT_GRID[count] : undefined) ?? GRID[count] ?? 'grid-cols-2 sm:grid-cols-4';

export const StatusFigureStats = <K extends string>({
  items, counts, display, alerts, active, onToggle, isLoading = false, error = false, onRetry, label, phoneDense = false, phoneCompact = false, phoneNoIcon = false,
}: StatusFigureStatsProps<K>) => {
  const failed = error && !isLoading;
  const formatCount = useStatCountFormat();
  // Four cards sit in one row of stacked tiles on phones everywhere except the calendar, which asks for phoneDense.
  const oneRowPhone = phoneCompact || (items.length === 4 && !phoneDense);

  return (
    <div className={cn('grid w-full gap-2', oneRowPhone && 'max-sm:gap-1.5', gridClass(items.length, oneRowPhone))} role="group" aria-label={label}>
      {items.map((item) => {
        const look = item.tone ?? LOOK[item.kind];
        const Icon = look.icon;
        const count = counts[item.key] ?? 0;
        const shown = display?.[item.key] ?? formatCount(count);
        const selected = active === item.key && !failed;
        const alert = (alerts?.[item.key] ?? (item.kind === 'late' && count > 0)) && !failed && !isLoading;
        const retry = failed && !!onRetry;
        // Nothing late is good news: the late card only turns red once there is something to chase.
        const tile = item.kind === 'late' && !item.tone && count === 0 && !isLoading ? 'bg-text-light' : look.tile;

        const body = (
          <>
            <span className={cn('flex shrink-0 items-center justify-center rounded-lg text-white', phoneDense || oneRowPhone ? 'size-7 sm:size-9' : 'size-8 sm:size-9', phoneNoIcon && 'max-sm:hidden', tile)} aria-hidden="true">
              <Icon size={16} strokeWidth={2.5} />
            </span>
            <span className={cn('flex min-w-0 flex-col gap-0.5', oneRowPhone && 'max-lg:flex-col-reverse max-lg:items-center max-lg:gap-0 max-lg:max-w-full')}>
              <span className="min-w-0 truncate t-meta font-display font-semibold text-text-secondary">
                <span className="sm:hidden">{item.short ?? item.label}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </span>
              {isLoading ? (
                <Skeleton className="h-6 w-10" />
              ) : (
                <span className={cn(phoneNoIcon ? 't-figure sm:t-stat' : 't-section sm:t-stat', STAT_FIGURE, failed ? 'text-text-light' : alert ? 'text-danger' : 'text-text')}>
                  {failed ? '-' : shown}
                </span>
              )}
              {item.note && <span className={cn('truncate t-meta text-text-light', oneRowPhone ? 'hidden lg:block' : (item.noteOnPhone === false || phoneDense) && 'hidden sm:block')}>{item.note}</span>}
            </span>
          </>
        );

        if (!retry && (!onToggle || item.fixed)) {
          return (
            <div key={item.key} title={item.help} className={cn(CARD, oneRowPhone && PHONE_CARD)}>
              <span className="sr-only">{isLoading ? item.label : `${item.label}, ${shown}`}</span>
              <span aria-hidden="true" className="contents">{body}</span>
            </div>
          );
        }

        return (
          <button
            key={item.key}
            type="button"
            onClick={retry ? onRetry : () => onToggle?.(item.key)}
            aria-pressed={retry ? undefined : selected}
            aria-label={failed ? `${item.label}, couldn't load. Tap to try again` : isLoading ? item.label : `${item.label}, ${shown}`}
            title={failed ? "Couldn't load. Tap to try again." : item.help}
            className={cn(CARD, phoneDense && 'p-2 sm:p-3.5', oneRowPhone && PHONE_CARD, CARD_ACTION, selected && look.selected)}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
};
