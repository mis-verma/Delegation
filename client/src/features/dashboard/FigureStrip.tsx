import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { CountUp } from '../../components/countUp';
import { PANEL_CLASS } from '../../components/entityCard';
import { Skeleton } from '../../components/skeleton';
import { STAT_BAR_SMALL, STAT_FIGURE, STAT_PHONE_CENTER, STAT_ROW_PHONE_CENTER } from '../../components/statSurface';
import { useStatCountFormat } from '../../lib/statCount';
import type { FigureTone } from './FigureCard';
import { FIGURE_TEXT } from './scoreTone';

export interface StripFigure {
  key: string;
  label: string;
  /** A shorter word for phones, where up to four figures share the row. */
  short?: string;
  value: number | null;
  /** Shown in place of the number, for a duration or "19 of 24". */
  text?: string;
  format?: (n: number) => string;
  decimals?: number;
  tone?: FigureTone;
  /** How it moved since the period before. */
  change?: ReactNode;
  /** One line under the figure, from 640px up. */
  caption?: ReactNode;
  hint?: ReactNode;
  to?: string;
  onClick?: () => void;
  selected?: boolean;
  loading?: boolean;
  failed?: boolean;
}

const COLUMNS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 6: 'grid-cols-3 @5xl:grid-cols-6' };
const OVERLAY = 'absolute inset-0 cursor-pointer outline-none transition-colors duration-150 ease-out pointer-fine:hover:bg-text/[0.03] active:bg-text/[0.05] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50';

const StripCell = ({ figure, bare }: { figure: StripFigure; bare: boolean }) => {
  const { label, short, value, text, format, decimals = 0, tone = 'plain', change, caption, hint, to, onClick, selected = false, loading = false, failed = false } = figure;
  const formatCount = useStatCountFormat();
  const shownFormat = format ?? (decimals === 0 ? formatCount : undefined);
  const empty = failed || (value === null && text === undefined);
  const plain = text ?? (value === null ? 'no figure yet' : shownFormat ? shownFormat(value) : value.toFixed(decimals));
  const spoken = `${label}: ${loading ? 'loading' : failed ? "couldn't load" : plain}`;

  return (
    <div role="group" aria-label={spoken} aria-busy={loading || undefined} className={cn('relative flex min-w-0 flex-col gap-1 bg-surface px-1 py-3 max-sm:justify-between sm:gap-1.5 sm:p-4', STAT_PHONE_CENTER, bare && 'sm:px-5', selected && STAT_BAR_SMALL)}>
      {selected && <span aria-hidden="true" className="absolute inset-0 bg-primary-500/[0.07] dark:bg-primary-500/15" />}
      {to ? (
        <Link to={to} viewTransition aria-label={spoken} className={OVERLAY} />
      ) : onClick ? (
        <button type="button" onClick={onClick} aria-label={spoken} aria-pressed={figure.selected} className={OVERLAY} />
      ) : null}
      <span className={cn('pointer-events-none relative flex min-w-0 max-w-full items-center gap-1 t-meta font-medium text-text-secondary', STAT_ROW_PHONE_CENTER)}>
        <span className="min-w-0 line-clamp-2 leading-snug">
          {short ? <><span className="sm:hidden">{short}</span><span className="max-sm:hidden">{label}</span></> : label}
        </span>
        {hint && <span className="pointer-events-auto inline-flex shrink-0 max-sm:hidden">{hint}</span>}
      </span>
      <span className={cn('pointer-events-none relative flex min-h-6 max-w-full flex-wrap items-baseline gap-x-2 gap-y-1', STAT_ROW_PHONE_CENTER)}>
        {loading ? (
          <Skeleton className="h-6 w-14" />
        ) : (
          <>
            <span className={cn('t-stat', STAT_FIGURE, empty ? 'text-text-light' : FIGURE_TEXT[tone])}>
              {empty ? '-' : text ?? <CountUp value={value as number} decimals={decimals} format={shownFormat} fromZero />}
            </span>
            {!empty && change}
          </>
        )}
      </span>
      {(failed || caption) && (
        <span className="pointer-events-none relative t-meta leading-snug text-text-muted line-clamp-2 max-sm:hidden">{failed ? "Couldn't load" : caption}</span>
      )}
    </div>
  );
};

interface FigureStripProps {
  label: string;
  figures: readonly StripFigure[];
  updating?: boolean;
  /** For a strip that already sits inside a panel: the lines stay, the outline goes. */
  bare?: boolean;
}

/** One row of figures in one panel, split by thin lines. Phones keep the same row with shorter words. */
export const FigureStrip = ({ label, figures, updating = false, bare = false }: FigureStripProps) => (
  <div role="group" aria-label={label} aria-busy={updating || undefined} className={cn('@container', bare ? 'border-t border-border/60' : [PANEL_CLASS, 'overflow-hidden'])}>
    <div className={cn('grid gap-px bg-border/60', COLUMNS[figures.length] ?? 'grid-cols-3')}>
      {figures.map((figure) => <StripCell key={figure.key} figure={figure} bare={bare} />)}
    </div>
  </div>
);
