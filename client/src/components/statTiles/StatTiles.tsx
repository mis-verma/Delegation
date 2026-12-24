import { memo, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CountUp } from '../countUp';
import { Skeleton } from '../skeleton';
import { STAT_FIGURE } from '../statSurface';

export type StatTileTone = 'primary' | 'success' | 'sky' | 'gold' | 'danger' | 'quiet';

export interface StatTileItem {
  key: string;
  label: string;
  /** Label for tiles too narrow for the full one. */
  short?: string;
  icon: LucideIcon;
  tone: StatTileTone;
  /** A number counts up; a word such as "On" shows as it is; null reads as a dash. */
  value: number | string | null;
  /** The one thing worth knowing beside the figure, shown when there is room. */
  note?: string;
  /** Turns the figure red. */
  alert?: boolean;
  /** A tile either links somewhere or runs an action. */
  to?: string;
  onSelect?: () => void;
  /** Set when the tile works as a filter. */
  pressed?: boolean;
}

interface StatTilesProps {
  items: readonly StatTileItem[];
  label: string;
  isLoading?: boolean;
  className?: string;
}

const TONE: Readonly<Record<StatTileTone, { tile: string; surface: string; pressed: string }>> = {
  primary: { tile: 'bg-primary-600', surface: 'border-primary-500/20 bg-primary-500/8 hover:border-primary-500/45', pressed: 'border-primary-500 bg-primary-500/15' },
  success: { tile: 'bg-success', surface: 'border-success/20 bg-success/8 hover:border-success/45', pressed: 'border-success bg-success/15' },
  sky: { tile: 'bg-vivid-sky', surface: 'border-vivid-sky/20 bg-vivid-sky/8 hover:border-vivid-sky/45', pressed: 'border-vivid-sky bg-vivid-sky/15' },
  gold: { tile: 'bg-gold-deep', surface: 'border-gold-deep/20 bg-gold/12 hover:border-gold-deep/45', pressed: 'border-gold-deep bg-gold/20' },
  danger: { tile: 'bg-danger', surface: 'border-danger/20 bg-danger/8 hover:border-danger/45', pressed: 'border-danger bg-danger/15' },
  quiet: { tile: 'bg-text-light', surface: 'border-border bg-surface hover:border-border-hover', pressed: 'border-text-muted bg-surface-hover' },
};

const COLS: Readonly<Record<number, string>> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' };

// Phones show the figure over a short label; from sm up the icon joins them; from lg up they sit side by side with a note.
const TILE = cn(
  'stat-rise flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center outline-none transition-[border-color,background-color,scale] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/50',
  'lg:flex-row lg:gap-3 lg:rounded-2xl lg:p-3 lg:text-left',
);

const StatTile = memo(({ item, isLoading, index }: { item: StatTileItem; isLoading: boolean; index: number }) => {
  const { label, short = label, icon: Icon, value, note, alert, to, onSelect, pressed } = item;
  const tone = TONE[item.tone];
  const shell = {
    'aria-label': isLoading || value === null ? label : `${label}, ${value}`,
    style: { '--stat-delay': `${index * 60}ms` } as CSSProperties,
    className: cn(TILE, pressed ? tone.pressed : tone.surface),
  };
  const body = (
    <>
      <span className={cn('hidden size-7 shrink-0 items-center justify-center rounded-lg text-white sm:flex lg:size-10 lg:rounded-xl', tone.tile)} aria-hidden="true">
        <Icon className="size-4 lg:size-5" />
      </span>
      {isLoading ? (
        <Skeleton className="h-9 w-12 lg:w-20" />
      ) : (
        <span className="flex min-w-0 max-w-full flex-col-reverse lg:flex-1 lg:flex-col">
          <span className="min-w-0 truncate t-meta font-display font-semibold text-text-secondary">
            <span className="lg:hidden">{short}</span>
            <span className="max-lg:hidden">{label}</span>
          </span>
          <span className="flex min-w-0 items-baseline justify-center gap-2 lg:justify-start">
            <span className={cn('t-stat', STAT_FIGURE, alert ? 'text-danger' : 'text-text')}>
              {typeof value === 'number' ? <CountUp value={value} fromZero /> : (value ?? '-')}
            </span>
            {note && <span className="hidden min-w-0 truncate t-meta text-text-muted @6xl:block">{note}</span>}
          </span>
        </span>
      )}
    </>
  );
  return to
    ? <Link to={to} replace {...shell}>{body}</Link>
    : <button type="button" onClick={onSelect} aria-pressed={pressed} {...shell}>{body}</button>;
});
StatTile.displayName = 'StatTile';

/** The row of tinted figures at the top of an admin page. One row at every width. */
export const StatTiles = ({ items, label, isLoading = false, className }: StatTilesProps) => (
  <div role="group" aria-label={label} className={cn('@container w-full', className)}>
    <div className={cn('grid gap-1.5 lg:gap-3', COLS[items.length])}>
      {items.map((item, index) => <StatTile key={item.key} item={item} isLoading={isLoading} index={index} />)}
    </div>
  </div>
);
