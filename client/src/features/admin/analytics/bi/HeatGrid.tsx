import { memo, useCallback, useLayoutEffect, useMemo, useRef, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';
import type { MatrixBucket, MatrixCell, MatrixPeriod, MatrixResponse } from '../../../../api/scores';
import { HEAT_KEY, heatExact, heatFill, heatLabel, heatLook } from '../../../../lib/heatScale';
import { formatPctFixed } from '../../../../lib/percent';
import { MODULE_LABEL } from '../../../../lib/scoreLabels';
import { useOrgToday } from '../../../checklist/useOrgToday';
import { useScrollToToday } from '../../../../lib/useScrollToToday';
import { bucketShortLabel, bucketTitle, PERIOD_NOUN } from './biTimeUtils';
import { BI_MODULES, cellDue, cellValue, measureLabel, moduleTitle, type BiMeasure, type BiModule, type DetailRow } from './biMetrics';
import { HeatTooltip, type HeatTipContent, type HeatTipLine, type HeatTooltipHandle } from './HeatTooltip';

interface HeatRow extends DetailRow {
  cells: (MatrixCell | null)[];
  left?: boolean;
}

interface HeatGridProps {
  matrix: MatrixResponse;
  module: BiModule;
  measure: BiMeasure;
  lowestFirst: boolean;
  totalLabel: string;
  maxRows?: number;
  showTotal?: boolean;
  /** Whole numbers in the boxes (glance views); the tooltip and details keep the exact figure. */
  rounded?: boolean;
  /** Header over the name column, e.g. "Department"; phones show `nameShort` when given. */
  nameLabel?: string;
  nameShort?: string;
  /** Header over the last column, e.g. "Week". */
  overallLabel?: string;
  onOpen: (row: DetailRow, bucketIndex: number | null) => void;
}

const WHOLE = 'whole';
const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ARROWS = new Set(['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']);
const ROW_STEP: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
const COL_STEP: Partial<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

const weekdayIndex = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

const whenText = (period: MatrixPeriod, bucket: MatrixBucket | undefined): string => {
  if (!bucket) return 'Whole period';
  return period === 'day' ? `${WEEKDAY_LONG[weekdayIndex(bucket.from)] ?? ''}, ${bucketTitle(period, bucket)}` : bucketTitle(period, bucket);
};

const linesFor = (cell: MatrixCell | null, module: BiModule): HeatTipLine[] => {
  if (!cell) return [];
  const describe = (done: number, due: number, late: number) => `${done} of ${due} done${late > 0 ? `, ${late} late` : ''}`;
  if (module === 'all') {
    return BI_MODULES.filter((m) => cell[m].due > 0).map((m) => ({ label: MODULE_LABEL[m], value: describe(cell[m].done, cell[m].due, cell[m].late) }));
  }
  const block = cell[module];
  return block.due > 0 ? [{ label: MODULE_LABEL[module], value: describe(block.done, block.due, block.late) }] : [];
};

interface RowViewProps {
  row: HeatRow;
  r: number;
  module: BiModule;
  measure: BiMeasure;
  period: MatrixPeriod;
  buckets: MatrixBucket[];
  todayIndex: number;
  rounded: boolean;
}

const roundedLabel = (value: number) => String(Math.round(value));

const HeatRowView = memo(function HeatRowView({ row, r, module, measure, period, buckets, todayIndex, rounded }: RowViewProps) {
  const isTotal = row.id === 'total';
  const overall = cellValue(row.whole, module, measure);
  const rule = isTotal ? 'border-b-2 border-b-border/70' : 'border-b border-b-border/30';
  return (
    <tr className={cn('group/row', isTotal && 'bg-surface-hover/40')}>
      <th scope="row" className={cn('sticky left-0 z-10 w-[4.5rem] min-w-[4.5rem] px-0.5 py-px text-left sm:w-44 sm:min-w-36 sm:px-1', rule, isTotal ? 'bg-surface-hover' : 'bg-surface')}>
        <button
          type="button"
          data-r={r}
          data-c={WHOLE}
          aria-haspopup="dialog"
          aria-label={`${row.name}: open the details`}
          title={row.name}
          className="flex min-h-8 w-full cursor-pointer items-center gap-1 rounded-md px-1 text-left sm:gap-1.5 sm:min-h-9 sm:px-2 outline-none transition-colors duration-150 group-hover/row:bg-primary-500/[0.06] hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/50 pointer-coarse:min-h-10"
        >
          <span className={cn('line-clamp-2 min-w-0 flex-1 break-words t-meta font-display leading-tight text-text', isTotal ? 'font-extrabold' : 'font-semibold')}>{row.name}</span>
          {row.left && <span className="shrink-0 rounded-full bg-surface-hover px-1.5 t-meta font-medium text-text-muted">Left</span>}
        </button>
      </th>
      {row.cells.map((cell, c) => {
        const value = cellValue(cell, module, measure);
        return (
          <td key={c} className={cn('p-px sm:p-0.5', rule, c === todayIndex && 'bg-primary-500/[0.04]')}>
            <button
              type="button"
              data-r={r}
              data-c={c}
              aria-haspopup="dialog"
              aria-label={`${row.name}, ${whenText(period, buckets[c])}: ${value === null ? 'nothing due' : heatExact(value)}. Open the details.`}
              style={value === null ? undefined : heatLook(value)}
              className={cn(
                'flex h-8 w-full min-w-6 cursor-pointer items-center justify-center rounded-md t-meta font-display font-semibold tabular-nums outline-none sm:h-9 sm:min-w-9 pointer-coarse:h-10',
                'transition-[box-shadow,transform] duration-150 ease-out hover:ring-2 hover:ring-primary-500/55 hover:ring-offset-1 hover:ring-offset-surface active:scale-[0.94]',
                'focus-visible:ring-2 focus-visible:ring-primary-500/70 focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
                value === null && 'bg-surface-hover/40 text-text-light',
              )}
            >
              {value === null ? <span className="size-1 rounded-full bg-current" aria-hidden="true" /> : rounded ? roundedLabel(value) : heatLabel(value)}
            </button>
          </td>
        );
      })}
      <td className={cn('border-l border-l-border/40 px-0.5 py-px sm:px-2 sm:py-0.5', rule)}>
        <button
          type="button"
          data-r={r}
          data-c={WHOLE}
          aria-haspopup="dialog"
          aria-label={`${row.name}, whole period: ${overall === null ? 'nothing due' : heatExact(overall)}. Open the details.`}
          style={overall === null ? undefined : heatLook(overall)}
          className={cn(
            'flex h-8 w-full min-w-10 cursor-pointer items-center justify-center rounded-full px-1 t-meta font-display font-bold tabular-nums outline-none transition-[box-shadow] duration-150 sm:h-9 sm:min-w-14 pointer-coarse:h-10',
            'hover:ring-2 hover:ring-primary-500/55 hover:ring-offset-1 hover:ring-offset-surface focus-visible:ring-2 focus-visible:ring-primary-500/70',
            overall === null && 'text-text-light',
          )}
        >
          {rounded && overall !== null ? `${roundedLabel(overall)}%` : formatPctFixed(overall)}
        </button>
      </td>
    </tr>
  );
});

export const HeatGrid = ({ matrix, module, measure, lowestFirst, totalLabel, maxRows, showTotal = true, rounded = false, nameLabel = 'Name', nameShort, overallLabel, onOpen }: HeatGridProps) => {
  const { period, buckets } = matrix;
  const today = useOrgToday();
  const tipRef = useRef<HeatTooltipHandle>(null);
  const headRefs = useRef<(HTMLTableCellElement | null)[]>([]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeCol = useRef<number | null>(null);

  const rows = useMemo<HeatRow[]>(() => {
    const sorted: HeatRow[] = [...matrix.rows].sort((a, b) => {
      const x = cellValue(a.whole, module, measure);
      const y = cellValue(b.whole, module, measure);
      if (x === null && y === null) return a.name.localeCompare(b.name);
      if (x === null) return 1;
      if (y === null) return -1;
      return (lowestFirst ? x - y : y - x) || cellDue(b.whole, module) - cellDue(a.whole, module) || a.name.localeCompare(b.name);
    }).filter((r) => cellValue(r.whole, module, measure) !== null).slice(0, maxRows ?? Infinity);
    const total: HeatRow = { id: 'total', name: totalLabel, kind: 'total', whole: matrix.total.whole, cells: matrix.total.cells };
    return showTotal ? [total, ...sorted] : sorted;
  }, [matrix, module, measure, lowestFirst, totalLabel, maxRows, showTotal]);

  const todayIndex = useMemo(() => buckets.findIndex((b) => today >= b.from && today <= b.to), [buckets, today]);
  const measureText = measureLabel(measure, module);
  const noun = PERIOD_NOUN[period];

  useScrollToToday(scrollerRef, `${buckets[0]?.from}|${buckets.length}|${today}`);
  const latest = useRef({ rows, module, measure, period, buckets, measureText, onOpen });
  useLayoutEffect(() => {
    latest.current = { rows, module, measure, period, buckets, measureText, onOpen };
  });

  const target = (el: EventTarget | null) => (el instanceof Element ? el.closest<HTMLElement>('[data-r]') : null);
  const position = (el: HTMLElement) => {
    const r = Number(el.dataset.r);
    const c = el.dataset.c === WHOLE ? null : Number(el.dataset.c);
    return { r, c };
  };

  const highlightColumn = useCallback((c: number | null) => {
    if (activeCol.current === c) return;
    if (activeCol.current !== null) headRefs.current[activeCol.current]?.removeAttribute('data-active');
    if (c !== null) headRefs.current[c]?.setAttribute('data-active', 'true');
    activeCol.current = c;
  }, []);

  const showTip = useCallback((el: HTMLElement) => {
    const { r, c } = position(el);
    const { rows: list, module: mod, measure: meas, period: per, buckets: bks, measureText: label } = latest.current;
    const row = list[r];
    if (!row) return;
    const cell = c === null ? row.whole : row.cells[c] ?? null;
    const content: HeatTipContent = {
      title: row.name,
      subtitle: whenText(per, c === null ? undefined : bks[c]),
      value: cellValue(cell, mod, meas),
      measure: label,
      lines: linesFor(cell, mod),
    };
    highlightColumn(c);
    tipRef.current?.show(el, content);
  }, [highlightColumn]);

  const hideTip = useCallback(() => {
    highlightColumn(null);
    tipRef.current?.hide();
  }, [highlightColumn]);

  const onPointerOver = (e: PointerEvent<HTMLTableElement>) => {
    if (e.pointerType === 'touch') return;
    const el = target(e.target);
    if (el) showTip(el);
    else hideTip();
  };

  const onFocus = (e: FocusEvent<HTMLTableElement>) => {
    const el = target(e.target);
    if (el?.matches(':focus-visible')) showTip(el);
  };

  const onBlur = (e: FocusEvent<HTMLTableElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hideTip();
  };

  const onClick = (e: MouseEvent<HTMLTableElement>) => {
    const el = target(e.target);
    if (!el) return;
    const { r, c } = position(el);
    const row = latest.current.rows[r];
    if (!row) return;
    hideTip();
    latest.current.onOpen(row, c);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTableElement>) => {
    if (e.key === 'Escape') {
      hideTip();
      return;
    }
    const el = target(e.target);
    if (!el || !ARROWS.has(e.key)) return;
    const { r, c } = position(el);
    const col = c ?? (el.closest('th') ? -1 : buckets.length);
    const nr = r + (ROW_STEP[e.key] ?? 0);
    const nc = col + (COL_STEP[e.key] ?? 0);
    const selector = [nc < 0 && `th [data-r="${nr}"]`, nc >= buckets.length && `td:last-child [data-r="${nr}"]`, `[data-r="${nr}"][data-c="${nc}"]`].find(Boolean) as string;
    const next = e.currentTarget.querySelector<HTMLElement>(selector);
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div ref={scrollerRef} className="no-scrollbar relative overflow-x-auto overscroll-x-contain rounded-2xl ring-1 ring-inset ring-border/50">
        <table
          onClick={onClick}
          onPointerOver={onPointerOver}
          onPointerLeave={hideTip}
          onFocus={onFocus}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          className="w-full border-separate border-spacing-0"
        >
          <caption className="sr-only">{moduleTitle(module)} {measureText.toLowerCase()} by {noun}, one row per name. Pick a name or a box to open its details. Use the arrow keys to move between boxes.</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-[4.5rem] min-w-[4.5rem] border-b border-border/40 bg-surface px-1.5 py-1.5 text-left t-meta font-display font-semibold text-text-muted sm:w-44 sm:min-w-36 sm:px-3">{nameShort ? <><span className="sm:hidden" aria-hidden="true">{nameShort}</span><span className="max-sm:sr-only">{nameLabel}</span></> : nameLabel}</th>
              {buckets.map((b, i) => {
                const isToday = i === todayIndex;
                return (
                  <th
                    key={b.from}
                    ref={(el) => { headRefs.current[i] = el; }}
                    scope="col"
                    data-today={isToday}
                    title={bucketTitle(period, b)}
                    className={cn(
                      'border-b border-border/40 px-px py-1.5 text-center transition-colors duration-100 data-[active=true]:bg-primary-500/[0.08]',
                      isToday && 'bg-primary-500/[0.04]',
                    )}
                  >
                    <span className="flex flex-col items-center gap-0.5 leading-none">
                      {period === 'day' && (
                        <span className={cn('t-meta font-display font-medium', isToday ? 'text-primary-700 dark:text-primary-300' : 'text-text-light')}>
                          <span className="sm:hidden" aria-hidden="true">{WEEKDAY_SHORT[weekdayIndex(b.from)] ?? ''}</span>
                          <span className="max-sm:hidden" aria-hidden="true">{WEEKDAY_ABBR[weekdayIndex(b.from)] ?? ''}</span>
                          <span className="sr-only">{WEEKDAY_LONG[weekdayIndex(b.from)] ?? ''}</span>
                        </span>
                      )}
                      <span className={cn('t-meta font-display font-semibold tabular-nums', isToday ? 'text-primary-700 dark:text-primary-300' : 'text-text-secondary')}>
                        {bucketShortLabel(period, b)}
                      </span>
                      {isToday && (
                        <>
                          <span className="size-1 rounded-full bg-primary-600" aria-hidden="true" />
                          <span className="sr-only">Today</span>
                        </>
                      )}
                    </span>
                  </th>
                );
              })}
              <th scope="col" title="Whole period" className="border-b border-l border-border/40 px-1 py-1.5 text-center t-meta font-display font-semibold text-text-secondary sm:px-2">{overallLabel ?? <><span className="sm:hidden" aria-hidden="true">Ovr</span><span className="max-sm:hidden">Overall</span><span className="sr-only sm:hidden">Overall</span></>}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <HeatRowView key={row.id} row={row} r={r} module={module} measure={measure} period={period} buckets={buckets} todayIndex={todayIndex} rounded={rounded} />
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta font-medium text-text-muted" aria-label="Colour key">
        <span className="font-display font-semibold text-text-secondary">{measureText}</span>
        {HEAT_KEY.map(({ level, label }) => (
          <span key={level} className="inline-flex items-center gap-1" title={label}>
            <span className="size-3 rounded-sm" style={{ background: heatFill(level) }} aria-hidden="true" />
            <span className="sm:hidden" aria-hidden="true">{label.replace('Under ', '<').replace(' to ', '-')}</span>
            <span className="max-sm:sr-only">{label}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1" title="Nothing due">
          <span className="flex size-3 items-center justify-center rounded-sm bg-surface-hover/60 text-text-light" aria-hidden="true"><span className="size-1 rounded-full bg-current" /></span>
          <span className="sm:hidden" aria-hidden="true">None</span>
          <span className="max-sm:sr-only">Nothing due</span>
        </span>
        {matrix.truncated && <span>Top 30 rows.</span>}
        <span className="basis-full">
          <span className="sm:hidden">{rounded ? `Each box is one ${noun}'s score out of 100. Tap for details.` : `1 box = 1 ${noun}. Tap for details.`}</span>
          <span className="max-sm:hidden">
            {rounded ? `Each box is one ${noun}'s score out of 100.` : `Each box is one ${noun}, shown to one decimal.`}
            <span className="pointer-coarse:hidden"> Hover it for the exact figure, click it for details.</span>
            <span className="pointer-fine:hidden"> Tap it for details.</span>
          </span>
        </span>
      </div>

      <HeatTooltip ref={tipRef} />
    </div>
  );
};
