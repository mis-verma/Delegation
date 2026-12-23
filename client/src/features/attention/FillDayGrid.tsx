import { memo, useMemo, useRef } from 'react';
import { Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FillHeatmap, HeatmapRow } from '../../api/exceptions';
import { useScrollToToday } from '../../lib/useScrollToToday';
import { FillCountCell } from '../checklist/instance/FillCountCell';
import { COMPLIANCE_HELP, COUNT_CELL_CLASS, COUNT_HEAD_CLASS, fillTone } from '../checklist/instance/fillCount';
import { LevelAvatar } from './AttentionParts';
import { dayLookOf, dayMonthOf, weekdayOf } from './attentionDisplay';
import { PersonDayPopup } from './dayPopup/PersonDayPopup';
import { stepDay } from './dayPopup/dayCell';
import { useDayPopup } from './dayPopup/useDayPopup';
import { FillDayCell } from './FillDayCell';
import { fillByDay } from './fillToday';

const LEGEND = [
  dayLookOf({ state: 'done', done: 1 }),
  dayLookOf({ state: 'done', done: 1, late: 1 }),
  dayLookOf({ state: 'partial', done: 1 }),
  dayLookOf({ state: 'missed', done: 0 }),
  dayLookOf({ state: 'open', done: 0 }),
];

// From 640px up the two totals stay pinned at the right while the days scroll under them; a phone has no room to pin them.
// An inset line, not a border: collapsed table borders don't travel with a sticky cell.
const PIN_EDGE = 'shadow-[inset_1px_0_0_var(--color-border)]';
const PIN_FILLED = cn('w-28 min-w-28 bg-surface sm:sticky sm:right-28 sm:z-10', PIN_EDGE);
const PIN_COMPLIANCE = cn('w-28 min-w-28 bg-surface sm:sticky sm:right-0 sm:z-10', PIN_EDGE);
const ROW_HOVER = 'transition-colors duration-150 group-hover:bg-surface-hover';
const HEAD = 'sticky top-0 border-b border-border/60 bg-surface';

const sumOf = (people: readonly HeatmapRow[], pick: (p: HeatmapRow) => number | undefined) => people.reduce((n, p) => n + (pick(p) ?? 0), 0);

const EveryoneRow = memo(({ people, days, today }: { people: readonly HeatmapRow[]; days: readonly string[]; today: string }) => {
  const byDay = fillByDay(people);
  const due = sumOf(people, (p) => p.due);
  const filled = due - sumOf(people, (p) => p.missed);
  const good = sumOf(people, (p) => p.answersGood);
  const checked = sumOf(people, (p) => p.answersChecked);
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left">
        <span className="flex flex-col">
          <span className="t-card font-display font-bold leading-snug text-text">Everyone</span>
          <span className="t-meta font-medium leading-tight text-text-muted">% filled each day</span>
        </span>
      </th>
      {days.map((d) => {
        const pct = byDay.get(d);
        return (
          <td key={d} className={cn('px-0 py-2 text-center', d === today && 'bg-primary-500/10')}>
            {pct == null || d > today
              ? <span className="t-meta text-text-light" aria-label={`${dayMonthOf(d)}: nothing counted yet`}>–</span>
              : <span className={cn('t-meta font-display font-bold tabular-nums', fillTone(pct).text)} title={`${dayMonthOf(d)}: ${Math.round(pct)}% filled`}>{Math.round(pct)}</span>}
          </td>
        );
      })}
      <td className={cn(COUNT_CELL_CLASS, PIN_FILLED)}><FillCountCell done={filled} due={due} pct={due > 0 ? (filled / due) * 100 : null} /></td>
      <td className={cn(COUNT_CELL_CLASS, PIN_COMPLIANCE)}><FillCountCell done={good} due={checked} pct={checked > 0 ? (good / checked) * 100 : null} /></td>
    </tr>
  );
});
EveryoneRow.displayName = 'EveryoneRow';

interface PersonRowProps {
  person: HeatmapRow;
  shownDays: ReadonlySet<string>;
  today: string;
  /** The day of this row whose popup is open. */
  openDate?: string;
  onOpenDay: (userId: string, date: string, el: HTMLElement) => void;
  onOpenPerson: (userId: string) => void;
}

/** Memoised, so opening a day redraws one row and not the whole month. */
const PersonRow = memo(({ person: p, shownDays, today, openDate, onOpenDay, onOpenPerson }: PersonRowProps) => (
  <tr className="group transition-colors duration-150 hover:bg-surface-hover/40">
    <th scope="row" className={cn('sticky left-0 z-10 bg-surface px-2 py-1.5 text-left font-normal', ROW_HOVER)}>
      <button
        type="button"
        onClick={() => onOpenPerson(p.userId)}
        className="flex min-h-11 w-32 cursor-pointer items-center gap-2 rounded-lg px-1 text-left outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:w-56"
      >
        <span className="hidden sm:contents">
          <LevelAvatar name={p.name} src={p.avatarUrl} level={p.missedStreak >= 2 ? 'red' : null} size="sm" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 break-words t-card font-display font-semibold leading-snug text-text">{p.name}</span>
          {/* A phone scrolls its totals out of sight, so the rate sits under the name there. */}
          {p.fillRate != null && (
            <span className="t-meta leading-tight text-text-muted sm:hidden">
              <span className={cn('font-bold tabular-nums', fillTone(p.fillRate).text)}>{Math.round(p.fillRate)}%</span>
              {p.missedStreak >= 2 && <span className="font-medium text-danger"> · {p.missedStreak} missed</span>}
            </span>
          )}
          {p.missedStreak >= 2 ? (
            <span className="t-meta font-medium leading-tight text-danger max-sm:hidden">Missed {p.missedStreak} days running</span>
          ) : (p.departmentName || p.storeName) ? (
            <span className="line-clamp-1 t-meta leading-tight text-text-muted max-sm:hidden">{[p.departmentName, p.storeName].filter(Boolean).join(', ')}</span>
          ) : null}
        </span>
      </button>
    </th>
    {p.cells.filter((c) => shownDays.has(c.date)).map((c) => (
      <td key={c.date} className={cn('px-0 py-1.5 text-center', c.date === today && 'bg-primary-500/10')}>
        <FillDayCell userId={p.userId} personName={p.name} cell={c} future={c.date > today} selected={openDate === c.date} onOpen={onOpenDay} />
      </td>
    ))}
    <td className={cn(COUNT_CELL_CLASS, PIN_FILLED, ROW_HOVER)}><FillCountCell done={p.due - p.missed} due={p.due} pct={p.fillRate} /></td>
    <td className={cn(COUNT_CELL_CLASS, PIN_COMPLIANCE, ROW_HOVER)}><FillCountCell done={p.answersGood} due={p.answersChecked} pct={p.compliancePct} emptyTitle="None of their answers were checked in this period" /></td>
  </tr>
));
PersonRow.displayName = 'PersonRow';

interface FillDayGridProps {
  data: FillHeatmap;
  people: readonly HeatmapRow[];
  days: readonly string[];
  label: string;
  updating: boolean;
  onOpenPerson: (userId: string) => void;
}

export const FillDayGrid = ({ data, people, days, label, updating, onOpenPerson }: FillDayGridProps) => {
  const { today } = data;
  const scrollerRef = useRef<HTMLDivElement>(null);
  useScrollToToday(scrollerRef, `${data.from}|${today}`);
  const { selection, open, close, moveTo, openDateIn } = useDayPopup(scrollerRef);
  const shownDays = useMemo(() => new Set(days), [days]);
  const hasNoExhibition = people.some((p) => p.cells.some((c) => c.state === 'noExhibition'));

  const person = selection && people.find((p) => p.userId === selection.row);
  const cell = person?.cells.find((c) => c.date === selection?.date);
  const dayBeside = (dir: -1 | 1) => (person && selection
    ? stepDay(person.cells, selection.date, dir, (c) => c.total > 0 && c.date <= today && shownDays.has(c.date))
    : undefined);
  const prevDay = dayBeside(-1);
  const nextDay = dayBeside(1);

  return (
    <>
      <div ref={scrollerRef} className={cn('relative scroll-pl-36 scroll-pr-4 scroll-pt-14 overflow-auto sm:scroll-pl-64 sm:scroll-pr-56 overscroll-x-contain rounded-2xl border border-border/60 bg-surface custom-scrollbar transition-opacity duration-200 sm:max-h-[min(72svh,56rem)]', updating && 'opacity-80')}>
        <table className="w-max min-w-full border-collapse">
          <caption className="sr-only">Checklist fill by person, {label}</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(HEAD, 'left-0 z-30 px-3 py-2 text-left t-meta font-display font-semibold text-text-secondary')}>Person</th>
              {days.map((d) => {
                const isToday = d === today;
                return (
                  <th key={d} scope="col" data-today={isToday} className={cn(HEAD, 'z-20 w-6 min-w-6 px-0 py-2 text-center', isToday && 'bg-[color-mix(in_oklab,var(--color-primary-500)_10%,var(--color-surface))]')}>
                    <span className={cn('flex flex-col items-center leading-tight', d > today && 'opacity-50')}>
                      <span className={cn('t-meta font-semibold tabular-nums', isToday ? 'text-primary-700 dark:text-primary-300' : 'text-text-secondary')}>{Number(d.slice(8))}</span>
                      <span className="t-meta text-text-muted">{weekdayOf(d).slice(0, 1)}</span>
                    </span>
                  </th>
                );
              })}
              <th scope="col" data-pinned className={cn(COUNT_HEAD_CLASS, HEAD, 'z-20 sm:right-28 sm:z-30', PIN_EDGE)} title="Checklists filled, on time or late, out of checklists due">Completion</th>
              <th scope="col" data-pinned className={cn(COUNT_HEAD_CLASS, HEAD, 'z-20 sm:right-0 sm:z-30', PIN_EDGE)} title={COMPLIANCE_HELP}>Compliance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {people.length > 1 && <EveryoneRow people={people} days={days} today={today} />}
            {people.map((p) => (
              <PersonRow key={p.userId} person={p} shownDays={shownDays} today={today} openDate={openDateIn(p.userId)} onOpenDay={open} onOpenPerson={onOpenPerson} />
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5" aria-label="Legend">
        {LEGEND.map(({ label: name, disc, glyph: Glyph }) => (
          <li key={name} className="flex items-center gap-1.5 whitespace-nowrap t-meta font-medium text-text-muted">
            <span className={cn('flex size-4 shrink-0 items-center justify-center', disc)} aria-hidden="true">{Glyph && <Glyph size={10} strokeWidth={3.25} />}</span>
            {name}
          </li>
        ))}
        <li className="flex items-center gap-1.5 whitespace-nowrap t-meta font-medium text-text-muted">
          <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden="true"><span className="size-1.5 rounded-full bg-border" /></span>
          Nothing due
        </li>
        {hasNoExhibition && (
          <li className="flex items-center gap-1.5 whitespace-nowrap t-meta font-medium text-text-muted">
            <Minus className="size-4 shrink-0 text-text-light" aria-hidden="true" />
            No exhibition
          </li>
        )}
      </ul>

      {person && cell && (
        <PersonDayPopup
          place={selection}
          person={person}
          cell={cell}
          today={today}
          prevDay={prevDay}
          nextDay={nextDay}
          onPrev={moveTo(prevDay)}
          onNext={moveTo(nextDay)}
          onOpenPerson={(id) => { close(); onOpenPerson(id); }}
          onClose={close}
        />
      )}
    </>
  );
};
