import { useCallback, useMemo, useState } from 'react';
import { BriefcaseBusiness, CalendarClock, CalendarDays, CalendarOff, CalendarPlus, ChevronDown, Pencil, Store, Timer, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  CardMenu, Collapse, COMPACT_GRID, CompactCardSkeleton, CreateButton, EmptyState, Fab, InlineError, PeriodStepper, useConfirm,
} from '../../../components';
import type { Holiday } from '../../../api/holidays';
import { StatusFigureStats, type StatusFigureItem } from '../../dashboard/StatusFigureStats';
import { useOrgToday } from '../../checklist/useOrgToday';
import { departmentPickNames } from '../../departments/departmentPicks';
import { useDepartmentsQuery } from '../../tickets/hook';
import { previewHolidayClears, useCreateHolidaysMutation, useDeleteHolidayMutation, useExtraWorkingDaysQuery, useHolidaysQuery } from './hook';
import { DayCard, type DayFact } from './DayCard';
import { ExtraWorkingDaysSection } from './ExtraWorkingDaysSection';
import { HolidayForm } from './HolidayForm';
import { asUtc, countdownLabel, daysUntil, FULL_DAY, holidayClearsText } from './holidayDates';

const FIXED_NATIONAL = [
  { month: '01', day: '26', name: 'Republic Day' },
  { month: '08', day: '15', name: 'Independence Day' },
  { month: '10', day: '02', name: 'Gandhi Jayanti' },
];
const NATIONAL_HINT = 'Republic Day, Independence Day, Gandhi Jayanti';
const SOON_DAYS = 7;
const NO_HOLIDAYS: Holiday[] = [];

const removeHolidayText = (date: string, today: string) => {
  const day = FULL_DAY.format(asUtc(date));
  if (date < today) return `${day} is in the past. Removing it only takes it off the list. Past days are not filled in again.`;
  if (date === today) return `${day} becomes a normal working day again. Today's checklists appear in a moment.`;
  return `${day} becomes a normal working day again. Its checklists are created as usual when the day comes.`;
};

type HolidayFigure = 'total' | 'left' | 'next';

/** Same cards as Delegation and Checklists; information only, so none of them filter the list. */
const HOLIDAY_FIGURES: readonly StatusFigureItem<HolidayFigure>[] = [
  { key: 'total', kind: 'total', look: { icon: CalendarDays, tone: 'primary' }, label: 'Holidays', short: 'Total', help: 'Holidays in this year.' },
  { key: 'left', kind: 'pending', look: { icon: CalendarClock, tone: 'success' }, label: 'Still to come', short: 'Left', help: 'Holidays this year that have not happened yet.' },
  { key: 'next', kind: 'due', look: { icon: Timer, tone: 'gold' }, label: 'Next holiday', short: 'Next', help: 'How long until the next holiday.' },
];

/** The holiday list. Everyone can see it; `canManage` (Admin and PC) adds, changes and removes, and sets extra working days. */
export const HolidaysPage = ({ canManage }: { canManage: boolean }) => {
  const confirm = useConfirm();
  const today = useOrgToday();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [editing, setEditing] = useState<Holiday | 'new' | null>(null);
  const [showPast, setShowPast] = useState(false);

  const { data: holidays = NO_HOLIDAYS, isPending, isError, isFetching, refetch } = useHolidaysQuery(year);
  const { data: departments } = useDepartmentsQuery();
  const { data: extraDays } = useExtraWorkingDaysQuery(year, canManage);
  const { mutate: createMany } = useCreateHolidaysMutation();
  const { mutate: removeHoliday, isPending: removing } = useDeleteHolidayMutation();

  const { byDate, coming, past, usualDepartmentIds } = useMemo(() => {
    const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));
    return {
      byDate: new Map(sorted.map((h) => [h.date, h.name])),
      coming: sorted.filter((h) => h.date >= today),
      past: sorted.filter((h) => h.date < today).reverse(),
      usualDepartmentIds: sorted.findLast((h) => h.openDepartmentIds.length > 0)?.openDepartmentIds ?? [],
    };
  }, [holidays, today]);
  const taken = useMemo(() => new Set(byDate.keys()), [byDate]);
  const extraReasons = useMemo(() => new Map((extraDays ?? []).map((d) => [d.date, d.reason])), [extraDays]);

  const next = coming.at(0);
  const nextDiff = next ? daysUntil(next.date, today) : null;
  // A year that is over has nothing to come, so its holidays are the list itself.
  const pastOpen = showPast || !coming.length;

  const factsOf = (h: Holiday): DayFact[] => {
    const names = departmentPickNames(h.openDepartmentIds, departments ?? []);
    const extra = extraReasons.get(h.date);
    return [
      h.openDepartmentIds.length
        ? { icon: Store, tone: 'bg-success', label: names.length ? `${names.join(', ')} ${names.length === 1 ? 'works' : 'work'}` : 'Some departments work' }
        : { icon: CalendarOff, tone: 'bg-text-muted', label: 'Everyone is off' },
      ...(extra ? [{ icon: BriefcaseBusiness, tone: 'bg-status-progress', label: `Extra working day: ${extra}` }] : []),
    ];
  };

  const addNational = async () => {
    const batch = FIXED_NATIONAL.map((h) => ({ date: `${year}-${h.month}-${h.day}`, name: h.name, openDepartmentIds: [] }));
    const started = batch.map((h) => h.date).filter((d) => d <= today && !taken.has(d));
    try {
      const description = holidayClearsText(await previewHolidayClears(started, []));
      if (description && !(await confirm({ title: `Add the national holidays for ${year}?`, description, confirmLabel: 'Add holidays', cancelLabel: 'Cancel', variant: 'danger' }))) return;
      createMany(batch);
    } catch {
      toast.error("Couldn't check those dates. Try again.");
    }
  };

  const remove = async (h: Holiday) => {
    const ok = await confirm({ title: `Remove ${h.name}?`, description: removeHolidayText(h.date, today), confirmLabel: 'Remove holiday', cancelLabel: 'Keep it', variant: 'danger' });
    if (ok) removeHoliday(h.id);
  };

  const goPrevYear = useCallback(() => setYear((y) => Math.max(2000, y - 1)), []);
  const goNextYear = useCallback(() => setYear((y) => Math.min(2100, y + 1)), []);
  const national = { key: 'national', label: `National holidays for ${year}`, icon: Wand2 };

  const cards = (list: readonly Holiday[]) => (
    <ul className={COMPACT_GRID}>
      {list.map((h) => (
        <li key={h.id} className="grid min-w-0">
          <DayCard
            date={h.date}
            today={today}
            title={h.name}
            tone={daysUntil(h.date, today) <= SOON_DAYS ? 'accent' : 'plain'}
            facts={factsOf(h)}
            onOpen={canManage ? () => setEditing(h) : undefined}
            menu={canManage && (
              <CardMenu
                name={h.name}
                disabled={removing}
                items={[
                  { label: 'Edit holiday', icon: Pencil, onClick: () => setEditing(h) },
                  { label: 'Remove holiday', icon: Trash2, variant: 'destructive', separatorBefore: true, onClick: () => void remove(h) },
                ]}
              />
            )}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex w-full flex-col gap-4 sm:gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="hidden min-w-0 flex-1 t-meta font-display text-text-muted sm:block">Repeating checklists stop on a holiday, except for the departments that still work.</p>
        <PeriodStepper
          label={String(year)}
          onPrev={goPrevYear}
          onNext={goNextYear}
          prevLabel="Previous year"
          nextLabel="Next year"
          prevDisabled={year <= 2000}
          nextDisabled={year >= 2100}
          todayLabel={year !== thisYear ? 'This year' : undefined}
          onToday={() => setYear(thisYear)}
        />
        {canManage && (
          <CreateButton
            label="Add holiday"
            onClick={() => setEditing('new')}
            menu={[{ ...national, hint: NATIONAL_HINT, onSelect: () => void addNational() }]}
            className="max-md:hidden"
          />
        )}
      </div>

      <StatusFigureStats
        label="Holiday figures"
        items={next ? HOLIDAY_FIGURES.map((item) => (item.key === 'next' ? { ...item, note: next.name } : item)) : HOLIDAY_FIGURES}
        counts={{ total: holidays.length, left: coming.length, next: nextDiff ?? 0 }}
        display={{ next: nextDiff !== null ? countdownLabel(nextDiff) : 'None' }}
        isLoading={isPending}
      />

      {isError && <InlineError message="We couldn't load the holidays. Check your connection and try again." onRetry={() => refetch()} />}
      {isPending && <div className={COMPACT_GRID}>{[0, 1, 2].map((i) => <CompactCardSkeleton key={i} square facts={2} score={false} footer={false} />)}</div>}
      {!isPending && !isError && !isFetching && holidays.length === 0 && (
        <EmptyState
          icon={CalendarOff}
          title={`No holidays added for ${year}`}
          description={canManage ? 'Add one here, or start with the national holidays.' : 'Admin or PC adds the holidays for the year. Check back later.'}
          action={canManage ? { label: `Add the national holidays for ${year}`, onClick: () => void addNational(), icon: Wand2 } : undefined}
        />
      )}

      {coming.length > 0 && (
        <section aria-labelledby="holidays-coming" className="flex flex-col gap-3">
          <h2 id="holidays-coming" className="t-section font-display font-bold text-text">Coming up</h2>
          {cards(coming)}
        </section>
      )}
      {past.length > 0 && (
        <section aria-label={`Past holidays in ${year}`} className="flex flex-col">
          {coming.length > 0 ? (
            <button
              type="button"
              aria-expanded={pastOpen}
              aria-controls="holidays-past"
              onClick={() => setShowPast((v) => !v)}
              className="flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-lg t-card font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40"
            >
              Earlier in {year} ({past.length})
              <ChevronDown className={cn('size-4 transition-transform duration-150 ease-out', pastOpen && 'rotate-180')} aria-hidden />
            </button>
          ) : <h2 className="pb-3 t-section font-display font-bold text-text">Earlier in {year}</h2>}
          <Collapse id="holidays-past" open={pastOpen} innerClassName="flex flex-col">{cards(past)}</Collapse>
        </section>
      )}

      {canManage && <ExtraWorkingDaysSection year={year} today={today} holidayNames={byDate} />}

      {canManage && (
        <Fab
          icon={CalendarPlus}
          sheetTitle="Holidays"
          actions={[
            { key: 'holiday', label: 'Add a holiday', description: 'One day or a run of days', icon: CalendarPlus, onClick: () => setEditing('new') },
            { ...national, description: NATIONAL_HINT, onClick: () => void addNational() },
          ]}
        />
      )}
      {editing && (
        <HolidayForm
          key={editing === 'new' ? 'new' : editing.id}
          holiday={editing === 'new' ? undefined : editing}
          taken={taken}
          today={today}
          usualDepartmentIds={usualDepartmentIds}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};
