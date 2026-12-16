import { memo, useCallback, useMemo, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, CalendarClock, CalendarDays, CalendarOff, CalendarPlus, ChevronDown, Info, Timer, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  Button, DatePicker, EmptyState, Fab, IconChip, InlineError, Input, NoticeBanner, PANEL_CLASS, PeriodStepper, Skeleton,
} from '../../../components';
import { useConfirm } from '@/components/confirmDialog';
import { StatusFigureStats, type StatusFigureItem } from '../../dashboard/StatusFigureStats';
import { StatusPhoneStrip } from '../../dashboard/StatusPhoneStrip';
import { plainTone, type StatusPhoneItem } from '../../dashboard/statusPhoneItems';
import { useOrgToday } from '../../checklist/useOrgToday';
import { useCreateHolidayMutation, useCreateHolidaysMutation, useDeleteHolidayMutation, useExtraWorkingDaysQuery, useHolidaysQuery, previewHolidayClears } from './hook';
import type { Holiday } from '../../../api/holidays';
import { ExtraWorkingDaysSection } from './ExtraWorkingDaysSection';
import { DateBadge } from './DateBadge';
import { asUtc, countdownLabel, DAY_MS, dayNumber, daysUntil, FIELD_LABEL, fromDateKey, FULL_DAY, INPUT_LABEL, MONTH_LONG, plural, ROW_CLASS, DELETE_BUTTON_CLASS, toDateKey, utcKey, WEEKDAY, whenLabel } from './holidayDates';

const FIXED_NATIONAL = [
  { month: '01', day: '26', name: 'Republic Day' },
  { month: '08', day: '15', name: 'Independence Day' },
  { month: '10', day: '02', name: 'Gandhi Jayanti' },
];

const MAX_RANGE_DAYS = 60;

const datesBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = dayNumber(from); d <= dayNumber(to) && out.length < MAX_RANGE_DAYS; d++) out.push(utcKey(new Date(d * DAY_MS)));
  return out;
};

const WHEN_CHIP = {
  soon: 'bg-primary-500/10 text-primary-700 dark:text-primary-300',
  later: 'bg-surface-hover text-text-secondary',
};

const removeHolidayText = (day: string, date: string, today: string) => {
  if (date < today) return `${day} is in the past. Removing it only takes it off the list. Past days are not filled in again.`;
  if (date === today) return `${day} becomes a normal working day again. Today's checklists appear within the hour.`;
  return `${day} becomes a normal working day again. Its checklists are created as usual when the day comes.`;
};

const HolidayRow = memo(({ holiday, today, extraReason, onDelete, busy }: { holiday: Holiday; today: string; extraReason?: string; onDelete?: (h: Holiday) => void; busy: boolean }) => {
  const diff = daysUntil(holiday.date, today);
  const past = diff < 0;
  const soon = diff >= 0 && diff <= 7;
  const when = whenLabel(diff);
  const day = asUtc(holiday.date);
  return (
    <li className={ROW_CLASS}>
      <DateBadge date={day} tone={soon ? 'accent' : 'muted'} past={past} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cn('t-card font-display font-semibold leading-snug', past ? 'text-text-muted' : 'text-text')}>{holiday.name}</p>
        <p className="t-meta font-display text-text-muted">
          {WEEKDAY.format(day)}
          {when && <span className="sm:hidden"> · {when}</span>}
        </p>
        {extraReason && <IconChip icon={BriefcaseBusiness} tone="bg-success" label={`Some people still work: ${extraReason}`} className="self-start" />}
      </div>
      {when && (
        <span className={cn('hidden h-6 shrink-0 items-center rounded-full px-2.5 t-meta font-display font-semibold sm:inline-flex', WHEN_CHIP[soon ? 'soon' : 'later'])}>
          {when}
        </span>
      )}
      {onDelete && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(holiday)}
          disabled={busy}
          aria-label={`Remove ${holiday.name}`}
          title="Remove this holiday"
          className={DELETE_BUTTON_CLASS}
        >
          <Trash2 size={16} aria-hidden />
        </Button>
      )}
    </li>
  );
});
HolidayRow.displayName = 'HolidayRow';

const HolidayRowSkeleton = () => (
  <div className="flex items-center gap-3 p-3 border-b border-border/60 last:border-0 sm:p-4">
    <Skeleton className="size-14 shrink-0 rounded-xl" />
    <div className="flex flex-col gap-1.5 flex-1">
      <Skeleton className="h-3.5 w-1/3 max-w-40" />
      <Skeleton className="h-3 w-1/4 max-w-24" />
    </div>
  </div>
);

type HolidayFigure = 'total' | 'left' | 'next';

/** Same cards as Delegation and Checklists; information only, so none of them filter the list. */
const HOLIDAY_FIGURES: readonly StatusFigureItem<HolidayFigure>[] = [
  { key: 'total', kind: 'total', tone: { icon: CalendarDays, tile: 'bg-primary-600', selected: '' }, label: 'Holidays', short: 'Total', help: 'Holidays in this year.' },
  { key: 'left', kind: 'pending', tone: { icon: CalendarClock, tile: 'bg-success', selected: '' }, label: 'Still to come', short: 'Left', help: 'Holidays this year that have not happened yet.' },
  { key: 'next', kind: 'due', tone: { icon: Timer, tile: 'bg-coral-600', selected: '' }, label: 'Next holiday', short: 'Next', help: 'How long until the next holiday.' },
];

const HOLIDAY_PHONE_FIGURES: readonly StatusPhoneItem<HolidayFigure>[] = [
  { key: 'total', label: 'Total', tone: plainTone },
  { key: 'left', label: 'Left', tone: plainTone },
  { key: 'next', label: 'Days to next', tone: plainTone },
];

/** The holiday list. Everyone can see it; `canManage` (Admin and PC) adds the form, removal and extra working days. */
export const HolidaysPage = ({ canManage }: { canManage: boolean }) => {
  const confirm = useConfirm();
  const today = useOrgToday();
  const thisYear = useMemo(() => Number(today.slice(0, 4)), [today]);
  const [year, setYear] = useState(thisYear);
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [name, setName] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [checking, setChecking] = useState(false);

  const { data: holidays, isPending, isError, isFetching, isPlaceholderData, refetch } = useHolidaysQuery(year);
  const createOne = useCreateHolidayMutation();
  const createMany = useCreateHolidaysMutation();
  const { mutate: removeHoliday, isPending: removing } = useDeleteHolidayMutation();
  const { data: extraDays } = useExtraWorkingDaysQuery(year, canManage);
  const extraReasonByDate = useMemo(() => new Map((extraDays ?? []).map((d) => [d.date, d.reason])), [extraDays]);
  const holidayNames = useMemo(() => new Map((holidays ?? []).map((h) => [h.date, h.name])), [holidays]);

  const months = useMemo(() => {
    const groups: { key: string; label: string; items: Holiday[] }[] = [];
    for (const h of [...(holidays ?? [])].sort((a, b) => a.date.localeCompare(b.date))) {
      const key = h.date.slice(0, 7);
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        group = { key, label: MONTH_LONG.format(asUtc(h.date)), items: [] };
        groups.push(group);
      }
      group.items.push(h);
    }
    return groups;
  }, [holidays]);

  const next = useMemo(() => (holidays ?? []).filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null, [holidays, today]);
  const total = holidays?.length ?? 0;
  const remaining = useMemo(() => (holidays ?? []).filter(h => h.date >= today).length, [holidays, today]);
  const dateValue = useMemo(() => (date ? fromDateKey(date) : null), [date]);
  const endValue = useMemo(() => (endDate ? fromDateKey(endDate) : null), [endDate]);
  const pickedDates = useMemo(() => (date ? (endDate > date ? datesBetween(date, endDate) : [date]) : []), [date, endDate]);

  const confirmClears = useCallback(async (dates: string[], label: string): Promise<boolean> => {
    const known = new Set((holidays ?? []).map(h => h.date));
    const risky = dates.filter(d => d <= today && !known.has(d));
    if (risky.length === 0) return true;
    setChecking(true);
    try {
      const { untouchedRuns, startedRuns } = await previewHolidayClears(risky);
      if (untouchedRuns === 0) return true;
      const clears = `This clears ${plural(untouchedRuns, 'checklist', 'checklists')} nobody started.`;
      const kept = startedRuns > 0 ? ` ${startedRuns} already started ${startedRuns === 1 ? 'is' : 'are'} kept.` : '';
      return await confirm({
        title: label,
        description: `${clears}${kept}`,
        confirmLabel: 'Add holiday',
        cancelLabel: 'Cancel',
        variant: 'danger',
      });
    } catch {
      toast.error("Couldn't check that date. Try again.");
      return false;
    } finally {
      setChecking(false);
    }
  }, [confirm, holidays, today]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pickedDates.length || !name.trim() || checking) return;
    const label = pickedDates.length === 1
      ? `Add ${name.trim()} on ${FULL_DAY.format(asUtc(date))}?`
      : `Add ${name.trim()} for ${pickedDates.length} days?`;
    if (!(await confirmClears(pickedDates, label))) return;
    const done = { onSuccess: () => { setDate(''); setEndDate(''); setName(''); setFormOpen(false); } };
    if (pickedDates.length === 1) createOne.mutate({ date, name: name.trim() }, done);
    else createMany.mutate(pickedDates.map((d) => ({ date: d, name: name.trim() })), done);
  };

  const addNational = async () => {
    const batch = FIXED_NATIONAL.map(h => ({ date: `${year}-${h.month}-${h.day}`, name: h.name }));
    if (checking || !(await confirmClears(batch.map(h => h.date), `Add the national holidays for ${year}?`))) return;
    createMany.mutate(batch);
  };

  const handleDelete = useCallback(async (holiday: Holiday) => {
    const day = FULL_DAY.format(asUtc(holiday.date));
    const ok = await confirm({
      title: `Remove ${holiday.name}?`,
      description: removeHolidayText(day, holiday.date, today),
      confirmLabel: 'Remove holiday',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (ok) removeHoliday(holiday.id);
  }, [confirm, removeHoliday, today]);

  const openForm = useCallback(() => {
    setFormOpen(true);
    requestAnimationFrame(() => document.getElementById('holiday-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, []);

  const goPrevYear = useCallback(() => setYear(y => Math.max(2000, y - 1)), []);
  const goNextYear = useCallback(() => setYear(y => Math.min(2100, y + 1)), []);
  const goThisYear = useCallback(() => setYear(thisYear), [thisYear]);

  const nextDiff = next ? daysUntil(next.date, today) : null;
  const figureCounts = { total, left: remaining, next: nextDiff ?? 0 };

  return (
    <div className="flex w-full flex-col gap-4 sm:gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="hidden min-w-0 flex-1 t-meta font-display text-text-muted sm:block">
          {canManage ? 'Days off for everyone, and extra working days such as Sunday overtime.' : 'Days off for everyone. Repeating checklists do not run on these days.'}
        </p>
        <PeriodStepper
          label={String(year)}
          onPrev={goPrevYear}
          onNext={goNextYear}
          prevLabel="Previous year"
          nextLabel="Next year"
          prevDisabled={year <= 2000}
          nextDisabled={year >= 2100}
          todayLabel={year !== thisYear ? 'This year' : undefined}
          onToday={goThisYear}
        />
      </div>

      <div className={cn('transition-opacity duration-200', isPlaceholderData && 'opacity-50')} aria-busy={isPlaceholderData}>
        <StatusPhoneStrip
          label="Holiday figures"
          items={HOLIDAY_PHONE_FIGURES}
          counts={figureCounts}
          display={nextDiff === null ? { next: '-' } : undefined}
          isLoading={isPending}
        />
        <div className="hidden sm:block">
          <StatusFigureStats
            label="Holiday figures"
            items={next ? HOLIDAY_FIGURES.map((item) => (item.key === 'next' ? { ...item, note: next.name } : item)) : HOLIDAY_FIGURES}
            counts={figureCounts}
            display={{ next: nextDiff !== null ? countdownLabel(nextDiff) : 'None' }}
            isLoading={isPending}
            phoneCompact
          />
        </div>
      </div>

      <div className={cn('grid gap-6', canManage && 'lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start')}>
        <div className="flex flex-col gap-6 min-w-0 order-2 lg:order-1">
          {isPending && (
            <div className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
              {[0, 1, 2].map(i => <HolidayRowSkeleton key={i} />)}
            </div>
          )}

          {isError && <InlineError message="We couldn't load the holidays. Check your connection and try again." onRetry={() => refetch()} />}

          {!isPending && !isError && !isFetching && total === 0 && (
            <EmptyState
              icon={CalendarOff}
              title={`No holidays added for ${year}`}
              description={canManage ? 'Add one here, or start with the national holidays.' : 'Admin or PC adds the holidays for the year. Check back later.'}
              action={canManage ? { label: `Add the national holidays for ${year}`, onClick: () => void addNational(), icon: Wand2 } : undefined}
            />
          )}

          <div className={cn('flex flex-col gap-4 transition-opacity duration-200', isFetching && !isPending && 'opacity-60')}>
            {months.map(group => (
              <section key={group.key} aria-label={group.label} className="flex flex-col gap-2">
                <h2 className="flex items-center gap-2 t-card font-display font-bold text-text">
                  {group.label}
                  <IconChip icon={CalendarDays} tone="bg-primary-600" label={plural(group.items.length, 'day', 'days')} />
                </h2>
                <ul className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
                  {group.items.map(h => <HolidayRow key={h.id} holiday={h} today={today} extraReason={extraReasonByDate.get(h.date)} onDelete={canManage ? handleDelete : undefined} busy={removing} />)}
                </ul>
              </section>
            ))}
          </div>
        </div>

        {canManage && <aside className="flex flex-col gap-4 order-1 lg:order-2 lg:sticky lg:top-4">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="hidden gap-2 md:flex lg:hidden"
            onClick={() => setFormOpen(v => !v)}
            aria-expanded={formOpen}
            aria-controls="holiday-form"
          >
            <CalendarPlus size={16} aria-hidden />
            Add a holiday
            <ChevronDown size={15} aria-hidden className={cn('transition-transform duration-200 motion-reduce:transition-none', formOpen && 'rotate-180')} />
          </Button>
          <form id="holiday-form" onSubmit={submit} className={cn(PANEL_CLASS, 'flex scroll-mt-28 flex-col gap-4 p-4 sm:p-5', !formOpen && 'hidden lg:flex')}>
            <div className="flex items-center gap-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-500/10 text-primary-700 dark:text-primary-300" aria-hidden="true"><CalendarPlus size={16} strokeWidth={2.25} /></span>
              <h2 className="t-card font-display font-bold text-text">Add a holiday</h2>
            </div>
            <div role="group" aria-labelledby="holiday-date-label" className="flex flex-col gap-1.5">
              <span id="holiday-date-label" className={FIELD_LABEL}>Date</span>
              <DatePicker value={dateValue} onChange={d => { const key = d ? toDateKey(d) : ''; setDate(key); if (endDate && key && endDate < key) setEndDate(''); }} placeholder="Pick a date" triggerClassName="h-11 rounded-xl" />
            </div>
            <div role="group" aria-labelledby="holiday-end-label" className="flex flex-col gap-1.5">
              <span id="holiday-end-label" className={FIELD_LABEL}>Last day (only if it runs several days)</span>
              <DatePicker value={endValue} onChange={d => setEndDate(d ? toDateKey(d) : '')} placeholder="Same day" minDate={dateValue ?? undefined} disabled={!date} triggerClassName="h-11 rounded-xl" />
              {pickedDates.length > 1 && <span className="t-meta font-display text-text-muted">{pickedDates.length} days, each added as its own holiday.</span>}
            </div>
            <Input
              id="holiday-name"
              label="Name"
              labelClassName={INPUT_LABEL}
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={100}
              placeholder="e.g. Diwali"
              className="h-11"
            />
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="lg" className="flex-1 lg:hidden" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1" disabled={!pickedDates.length || !name.trim()} isLoading={createOne.isPending || createMany.isPending || checking}>
                {pickedDates.length > 1 ? `Add ${pickedDates.length} holidays` : 'Add holiday'}
              </Button>
            </div>
            <div className="flex flex-col gap-2 border-t border-border/60 pt-4">
              <Button type="button" variant="outline" size="sm" onClick={() => void addNational()} isLoading={createMany.isPending || checking} className="self-start pointer-coarse:h-11">
                <Wand2 size={14} aria-hidden />
                Add national holidays for {year}
              </Button>
              <p className="t-meta font-display leading-relaxed text-text-muted">
                Republic Day (26 Jan), Independence Day (15 Aug), Gandhi Jayanti (2 Oct). Festival dates change every year, so add those yourself.
              </p>
            </div>
          </form>

          <div className="hidden lg:block">
            <NoticeBanner tone="info" icon={Info}>
              No repeating checklist runs on a holiday, daily, weekly or monthly, so nobody misses one and scores do not drop.
              One-time checklists still run. A checklist someone already started that day stays. Adding a date that has
              passed also clears that day's unfilled checklists. To keep some people working, add an extra working day below.
            </NoticeBanner>
          </div>
        </aside>}
      </div>

      {canManage && !formOpen && (
        <Fab
          icon={CalendarPlus}
          sheetTitle="Holidays"
          actions={[
            { key: 'holiday', label: 'Add a holiday', description: 'One day or a run of days', icon: CalendarPlus, onClick: openForm },
            { key: 'national', label: `Add national holidays for ${year}`, description: 'Republic Day, Independence Day, Gandhi Jayanti', icon: Wand2, onClick: () => void addNational() },
          ]}
        />
      )}

      {canManage && (
        <div className="border-t border-border/60 pt-6">
          <ExtraWorkingDaysSection year={year} today={today} holidayNames={holidayNames} />
        </div>
      )}
    </div>
  );
};
