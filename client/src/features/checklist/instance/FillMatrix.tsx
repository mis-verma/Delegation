import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ChevronRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PANEL_CLASS } from '../../../components';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { formatWholePct } from '../../../lib/percent';
import type { WeeklyCell, WeeklyCellState, WeeklyReport } from '../../../api/checklistInstances';
import { STATE, groupByChecklist } from './fillMatrixState';
import { useScrollToToday } from '../../../lib/useScrollToToday';
import { RECURRENCE_LABEL, splitRunTitle } from '../checklistDisplay';
import { DAY_LOOK, LATE_DISC } from '../../attention/attentionDisplay';
import { ChecklistDayPopup } from '../../attention/dayPopup/ChecklistDayPopup';
import { DAY_CELL_ATTR, stepDay } from '../../attention/dayPopup/dayCell';
import { useDayPopup } from '../../attention/dayPopup/useDayPopup';
import { FillCountCell } from './FillCountCell';
import { COMPLIANCE_HELP, COUNT_CELL_CLASS, COUNT_HEAD_CLASS, fillTone, formatCount } from './fillCount';

type WeeklyReportRow = WeeklyReport['rows'][number];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const SHORT_DATE = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

const shortDate = (date: string) => SHORT_DATE.format(new Date(`${date}T00:00:00Z`));

const Ring = ({ percent, tone, dashed, size = 28, children }: { percent: number; tone: string; dashed?: boolean; size?: number; children?: React.ReactNode }) => {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <span className={cn('relative inline-flex items-center justify-center shrink-0', tone)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="4" className="stroke-border-hover" strokeDasharray={dashed ? '3 4' : undefined} />
        {!dashed && percent > 0 && (
          <circle cx="18" cy="18" r={r} fill="none" strokeWidth="4" strokeLinecap="round" stroke="currentColor" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(percent, 100) / 100)} />
        )}
      </svg>
      {children && <span className="absolute inset-0 flex items-center justify-center">{children}</span>}
    </span>
  );
};

// A finished day is the same soft disc By person uses; only a day in progress keeps its ring, to show how far it got.
const DISC: Partial<Record<WeeklyCellState, string>> = {
  done: DAY_LOOK.done.cell,
  late: LATE_DISC,
  missed: DAY_LOOK.missed.cell,
  partial: DAY_LOOK.partial.cell,
};

const StateMark = ({ state, percent, small = false }: { state: WeeklyCellState; percent: number; small?: boolean }) => {
  const Icon = STATE[state].icon;
  const disc = DISC[state];
  if (disc) return <span className={cn('flex shrink-0 items-center justify-center', small ? 'size-4' : 'size-7', disc)} aria-hidden>{Icon && <Icon size={small ? 10 : 14} strokeWidth={3} />}</span>;
  return <Ring percent={percent} tone={STATE[state].tone} dashed={state === 'holiday'} size={small ? 16 : 28}>{Icon && <Icon size={small ? 9 : 12} strokeWidth={3} />}</Ring>;
};

const CELL_BOX = 'inline-flex items-center justify-center size-11 sm:size-10';

// The two totals stay in sight at the right edge while a long month scrolls under them.
const PIN_COMPLETION = 'sm:sticky sm:right-28 sm:border-l sm:border-border/60';
const PIN_COMPLIANCE = 'sticky right-0';
const PINNED_CELL = 'bg-surface transition-colors duration-150 group-hover:bg-surface-hover';

const DUE_STATES: ReadonlySet<WeeklyCellState> = new Set<WeeklyCellState>(['done', 'late', 'missed', 'open', 'partial']);

const rowKeyOf = (row: WeeklyReportRow) => `${row.definitionId}|${row.storeId}|${row.scopeKey}`;
const hasRuns = (cell: WeeklyCell) => !!cell.runId || DUE_STATES.has(cell.state);

type OpenDay = (row: string, date: string, el: HTMLElement) => void;

const FillCell = memo(({ cell, name, rowKey, selected, onOpen }: { cell: WeeklyCell; name: string; rowKey: string; selected: boolean; onOpen: OpenDay }) => {
  const s = STATE[cell.state];
  const percent = cell.total ? Math.round((cell.done / cell.total) * 100) : 0;
  const stateLabel = cell.state === 'open' && cell.done === 0 ? 'Not started' : s.label;
  const label = `${name}, ${shortDate(cell.date)}: ${stateLabel}${cell.total ? `, ${cell.done} of ${cell.total} done` : ''}${cell.compliance !== null ? `, answers right ${formatWholePct(cell.compliance)}` : ''}`;

  if (cell.state === 'summary') {
    const due = cell.due ?? 0;
    const questions = cell.questionsDue ? `, ${formatCount(cell.questionsDone ?? 0)} of ${formatCount(cell.questionsDue)} questions done` : '';
    const detail = due === 0 && !cell.open
      ? 'Nothing was due'
      : `${due} due: ${cell.onTime ?? 0} on time, ${cell.late ?? 0} late, ${cell.missed ?? 0} not filled${cell.open ? `, ${cell.open} still open (not counted yet)` : ''}${questions}${cell.compliance !== null ? `, answers right ${formatWholePct(cell.compliance)}` : ''}`;
    const monthName = new Date(`${cell.date}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            title={`${name}, ${monthName}: ${detail}`}
            aria-label={`${name}, ${monthName}: ${detail}`}
            className={cn(CELL_BOX, 'w-14 sm:w-14 rounded-lg cursor-pointer hover:bg-surface-hover transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40')}
          >
            {cell.completion == null
              ? <Minus size={14} className="text-text-light" aria-hidden />
              : <span className={cn('t-card font-display font-bold tabular-nums', fillTone(cell.completion).text)}>{formatWholePct(cell.completion)}</span>}
          </button>
        </PopoverTrigger>
        <PopoverContent className="flex w-64 flex-col gap-2 p-3">
          <div className="flex flex-col">
            <p className="t-card font-display font-bold text-text">{name}</p>
            <p className="t-meta font-display font-medium text-text-muted">{monthName}</p>
          </div>
          <p className="t-meta font-display text-text-secondary">{detail}</p>
        </PopoverContent>
      </Popover>
    );
  }

  if (!hasRuns(cell)) {
    return (
      <span role="img" className={cn(CELL_BOX, 'text-text-light')} title={`${shortDate(cell.date)}: ${s.label}`} aria-label={label}>
        {cell.state === 'holiday' ? <StateMark state="holiday" percent={0} /> : <Minus size={14} aria-hidden />}
      </span>
    );
  }
  return (
    <button
      type="button"
      {...{ [DAY_CELL_ATTR]: `${rowKey}|${cell.date}` }}
      aria-haspopup="dialog"
      aria-expanded={selected}
      title={label}
      aria-label={`${label}. Show the answers`}
      onClick={(e) => onOpen(rowKey, cell.date, e.currentTarget)}
      className={cn(CELL_BOX, 'cursor-pointer rounded-lg outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40', selected && 'bg-primary-500/15 ring-2 ring-inset ring-primary-500/50')}
    >
      <StateMark state={cell.state} percent={percent} />
    </button>
  );
});
FillCell.displayName = 'FillCell';

const openNote = (open: number) => (open ? `${open} open` : undefined);

interface MatrixRowProps {
  row: WeeklyReportRow;
  isShown: (date: string) => boolean;
  today: string;
  expandable?: boolean;
  expanded?: boolean;
  onToggle?: (definitionId: string) => void;
  nested?: boolean;
  /** Another row opens, so this one keeps the same space at its start and the names line up. Phones put the arrow after the name. */
  indent?: boolean;
  /** The day of this row whose popup is open. */
  openDate?: string;
  onOpen: OpenDay;
}

const MatrixRow = memo(({ row, isShown, today, expandable = false, expanded = false, onToggle, nested = false, indent = false, openDate, onOpen }: MatrixRowProps) => {
  // Most are daily, so only the others say how often they repeat.
  const repeat = !nested && row.recurrence && row.recurrence !== 'DAILY' ? RECURRENCE_LABEL[row.recurrence] : null;
  return (
  <tr className={cn('group border-b border-border/60 transition-colors duration-150 last:border-0 hover:bg-surface-hover/40', nested && 'bg-surface-hover/30')}>
    <th scope="row" className={cn('sticky left-0 z-10 bg-surface py-2.5 pr-3 font-normal transition-colors duration-150 group-hover:bg-surface-hover sm:pr-4', nested ? 'bg-linear-to-r from-surface-hover/30 to-surface-hover/30 pl-6 sm:pl-10' : 'pl-3 sm:pl-4')}>
      <span className="flex items-center gap-1">
        {expandable && (
          <button
            type="button"
            onClick={() => onToggle?.(row.definitionId)}
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Hide' : 'Show'} the people on ${row.name}`}
            className="inline-flex size-11 shrink-0 max-sm:order-last cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:size-8"
          >
            <ChevronRight className={cn('size-4 transition-transform duration-200', expanded && 'rotate-90')} aria-hidden />
          </button>
        )}
        {!expandable && indent && <span className="hidden size-8 shrink-0 sm:block" aria-hidden />}
        <span className="flex flex-col">
          <span className={cn('block w-28 sm:w-56 xl:w-80 font-display font-semibold text-text leading-snug line-clamp-2 break-words', nested ? 't-meta' : 't-card')}>{nested ? splitRunTitle(row.name).place ?? row.name : row.name}</span>
          <span className={cn('line-clamp-1 t-meta text-text-muted', !repeat && 'max-sm:hidden')}>
            {repeat && <span className="font-medium text-text-secondary">{repeat}</span>}
            <span className="max-sm:hidden">{repeat && row.storeName ? ', ' : ''}{row.storeName}</span>
          </span>
        </span>
      </span>
    </th>
    {row.cells.filter((cell) => isShown(cell.date)).map(cell => (
      <td key={cell.date} className={cn('px-1 py-1 text-center align-middle', cell.date === today && 'bg-primary-500/10')}><FillCell cell={cell} name={row.name} rowKey={rowKeyOf(row)} selected={openDate === cell.date} onOpen={onOpen} /></td>
    ))}
    <td className={cn(COUNT_CELL_CLASS, PINNED_CELL, PIN_COMPLETION)}>
      <FillCountCell done={row.completed} due={row.due} pct={row.completion} note={openNote(row.open)} />
    </td>
    <td className={cn(COUNT_CELL_CLASS, PINNED_CELL, PIN_COMPLIANCE, 'hidden border-l border-border/60 sm:table-cell')}>
      <FillCountCell done={row.answersGood} due={row.answersChecked} pct={row.compliance} emptyTitle="No answers were checked in this period" />
    </td>
  </tr>
  );
});
MatrixRow.displayName = 'MatrixRow';

interface FillMatrixProps {
  data: WeeklyReport;
  today: string;
  label: string;
  framed?: boolean;
  people?: readonly WeeklyReportRow[];
}

export const FillMatrix = ({ data, today, label, framed = true, people }: FillMatrixProps) => {
  const isMonthView = data.kind === 'month';
  // A month stops at today: the days after it hold nothing to read. A week keeps its seven columns.
  const showsAll = isMonthView || data.columns.length <= 7;
  const isShown = useCallback((key: string) => showsAll || key <= today, [showsAll, today]);
  const peopleByChecklist = useMemo(() => groupByChecklist(people), [people]);
  const anyExpandable = data.rows.some((row) => (peopleByChecklist.get(row.definitionId)?.length ?? 0) > 1);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // The first column widens once the people behind the rows arrive, which moves today along with it.
  useScrollToToday(scrollerRef, `${data.from}|${data.to}|${today}|${anyExpandable}`);
  const { selection, open, close, moveTo, openDateIn } = useDayPopup(scrollerRef);
  const openDateOf = (row: WeeklyReportRow) => openDateIn(rowKeyOf(row));
  const picked = selection && [...data.rows, ...(people ?? [])].find((row) => rowKeyOf(row) === selection.row);
  const pickedCell = picked?.cells.find((c) => c.date === selection?.date);
  const pickedRunIds = useMemo(() => {
    const kids = picked && data.rows.includes(picked) ? peopleByChecklist.get(picked.definitionId) : undefined;
    return new Set((kids ?? []).flatMap((kid) => kid.cells.find((c) => c.date === selection?.date)?.runId ?? []));
  }, [picked, data.rows, peopleByChecklist, selection?.date]);
  const dayBeside = (dir: -1 | 1) => (picked && selection ? stepDay(picked.cells, selection.date, dir, (c) => hasRuns(c) && isShown(c.date)) : undefined);
  const prevDay = dayBeside(-1);
  const nextDay = dayBeside(1);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = useCallback((id: string) => setExpandedIds((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  return (
    <>
      <div ref={scrollerRef} role="region" aria-label="Fill matrix, scrolls sideways" tabIndex={0} className={cn(framed ? PANEL_CLASS : 'rounded-lg border border-border/40', 'relative max-h-[min(72svh,56rem)] scroll-pl-40 scroll-pr-4 scroll-pt-16 overflow-auto sm:scroll-pl-80 sm:scroll-pr-56 overscroll-x-contain outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40')}>
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Checklist fill status, {label}</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-30 border-b border-border bg-surface px-3 sm:px-4 py-2.5 t-meta font-display font-semibold text-text-secondary">Checklist</th>
              {data.columns.filter((col) => isShown(col.key)).map((col) => (
                <th key={col.key} scope="col" data-today={col.key === today} className={cn('sticky top-0 z-20 border-b border-border bg-surface px-1 py-2 text-center', isMonthView ? 'w-16 min-w-16' : 'w-12 min-w-12', col.key === today && 'bg-[color-mix(in_oklab,var(--color-primary-500)_10%,var(--color-surface))]')} title={data.holidays[col.key]}>
                  {isMonthView ? (
                    <span className="t-meta font-display font-medium text-text-muted">{col.label}</span>
                  ) : (
                    <span className={cn('flex flex-col items-center t-meta font-display leading-tight', col.key === today ? 'font-bold text-primary-700 dark:text-primary-300' : 'text-text-muted font-medium')}>
                      {WEEKDAYS[new Date(`${col.key}T00:00:00Z`).getUTCDay()]}
                      <span className="tabular-nums t-card">{col.key.slice(8)}</span>
                      {data.holidays[col.key] && data.columns.length <= 7 && <span className="t-meta text-text-light">Holiday</span>}
                    </span>
                  )}
                </th>
              ))}
              <th scope="col" data-pinned className={cn(COUNT_HEAD_CLASS, 'sticky top-0 z-20 border-b border-border bg-surface sm:right-28 sm:z-30 sm:border-l')} title="Checklists filled out of checklists due">Completion</th>
              <th scope="col" data-pinned className={cn(COUNT_HEAD_CLASS, 'sticky right-0 top-0 z-30 hidden border-l border-b border-border bg-surface sm:table-cell')} title={COMPLIANCE_HELP}>Compliance</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.flatMap((row) => {
              const kids = peopleByChecklist.get(row.definitionId);
              const expandable = !!kids && kids.length > 1;
              const expanded = expandable && expandedIds.has(row.definitionId);
              return [
                <MatrixRow key={`${row.definitionId}-${row.storeId}-${row.scopeKey}`} row={row} isShown={isShown} today={today} indent={anyExpandable} expandable={expandable} expanded={expanded} onToggle={toggle} openDate={openDateOf(row)} onOpen={open} />,
                ...(kids && expanded ? kids.map((kid) => <MatrixRow key={`${kid.definitionId}-${kid.storeId}-${kid.scopeKey}`} row={kid} isShown={isShown} today={today} nested openDate={openDateOf(kid)} onOpen={open} />) : []),
              ];
            })}
          </tbody>
        </table>
      </div>

      <FillLegend data={data} />

      {picked && pickedCell && (
        <ChecklistDayPopup place={selection} row={picked} cell={pickedCell} today={today} runIds={pickedRunIds} prevDay={prevDay} nextDay={nextDay} onPrev={moveTo(prevDay)} onNext={moveTo(nextDay)} onClose={close} />
      )}
    </>
  );
};

const FillLegend = ({ data }: { data: WeeklyReport }) => {
  const isMonthView = data.kind === 'month';
  const holidayDays = Object.keys(data.holidays).sort();
  const hasPartial = data.rows.some((r) => r.cells.some((c) => c.state === 'partial'));
  return (
    <>
      {holidayDays.length > 0 && (
        <p className="t-meta font-display text-text-muted">
          Holiday: {holidayDays.map((d) => `${shortDate(d)}, ${data.holidays[d]}`).join('; ')}
        </p>
      )}

      {isMonthView ? (
        <p className="t-meta font-display text-text-muted">Each month shows the share of its due runs that got filled. Tap a month for the split.</p>
      ) : (
        <ul className="flex flex-wrap gap-x-4 gap-y-2 t-meta text-text-muted font-display" aria-label="Legend">
          {(['done', 'late', 'missed', ...(hasPartial ? ['partial' as const] : []), 'open', 'holiday'] as WeeklyCellState[]).map((k) => {
            return (
              <li key={k} className="inline-flex items-center gap-1.5">
                <StateMark state={k} percent={50} small />
                {STATE[k].label}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};
