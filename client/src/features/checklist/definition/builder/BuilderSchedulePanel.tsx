import { canOfferLateWindow, hasScheduleTimeMismatch, isOvernightWindow, isTimedRecurrence, lateWindowProblem } from './scheduleWindow';
import { earlySentence, repeatSentence, startDateHint, windowSentence } from './scheduleSummary';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Store, Repeat, CalendarDays, Plane, CalendarRange, CalendarClock, CalendarCheck, Target, Sun, Clock, AlertCircle, Moon, Check, Sunrise, Sunset, Hourglass, Eye, Info, Search, ListPlus, X, type LucideIcon,
} from 'lucide-react';
import { Button, DatePicker, InlineError, Input, MonthDayPicker, Skeleton, TimePicker, ToggleChip, WeekdayPicker, formatWeekdays, ordinalDay, weekdayShortName } from '../../../../components';
import { PICKER_SIZE, RECURRENCE_ORDER, RECURRENCE_REGISTRY } from '../../recurrenceRegistry';
import { cn } from '@/lib/utils';
import { useStoresQuery } from '../../hook';
import { WindowTimeline } from './WindowTimeline';
import { BLANK_EXHIBITION, rangeProblem, rosterSentence, summariseRange, type ExhibitionDraft } from './exhibitionRange';
import { ExhibitionRoster } from './ExhibitionRoster';
import { parseDateStr, toDateStr } from './scheduleDates';
import { BuilderField as Field, BuilderSection as Section } from './BuilderSection';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';


const RECURRENCE_ICON: Record<ChecklistRecurrence, LucideIcon> = {
  DAILY: Sun,
  TWICE_WEEKLY: CalendarCheck,
  WEEKLY: CalendarRange,
  TWICE_MONTHLY: CalendarCheck,
  MONTHLY: CalendarDays,
  QUARTERLY: CalendarClock,
  YEARLY: Repeat,
  ONE_TIME: Target,
};

const RECURRENCE_OPTIONS = RECURRENCE_ORDER.map((value) => ({ value, ...RECURRENCE_REGISTRY[value], icon: RECURRENCE_ICON[value] }));

const pickedChip = (recurrence: ChecklistRecurrence, picked: number[]): string =>
  picked.length === 0
    ? `0 of ${PICKER_SIZE}`
    : [...picked].sort((a, b) => a - b).map((n) => (recurrence === 'TWICE_WEEKLY' ? weekdayShortName(n) : ordinalDay(n))).join(' and ');

const WEEKDAY_PRESETS: { label: string; days: number[] }[] = [
  { label: 'Mon to Fri', days: [1, 2, 3, 4, 5] },
  { label: 'Mon to Sat', days: [1, 2, 3, 4, 5, 6] },
  { label: 'Fri to Mon', days: [5, 6, 0, 1] },
  { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
];

const sameDays = (a: number[], b: number[]) => a.length === b.length && b.every((d) => a.includes(d));

const addDays = (value: string, n: number): string => {
  const d = parseDateStr(value);
  if (!d) return '';
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};

const QUICK_WINDOWS: { label: string; opens: string; closes: string; late: string; icon: LucideIcon }[] = [
  { label: 'All day', opens: '', closes: '', late: '', icon: Sun },
  { label: 'Morning 9 AM to 1 PM', opens: '09:00', closes: '13:00', late: '', icon: Sunrise },
  { label: 'Store hours 9:30 AM to 6:30 PM', opens: '09:30', closes: '18:30', late: '21:00', icon: Clock },
  { label: 'Evening 6 PM to 11:59 PM', opens: '18:00', closes: '23:59', late: '', icon: Sunset },
  { label: 'Overnight 10 PM to 6 AM', opens: '22:00', closes: '06:00', late: '', icon: Moon },
];

interface BuilderSchedulePanelProps {
  storeIds: string[];
  onStoreIdsChange: (ids: string[]) => void;
  recurrence: ChecklistRecurrence;
  onRecurrenceChange: (value: ChecklistRecurrence) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  opensTime: string;
  onOpensTimeChange: (value: string) => void;
  cutoffTime: string;
  onCutoffTimeChange: (value: string) => void;
  lateUntilTime: string;
  onLateUntilTimeChange: (value: string) => void;
  activeWeekdays: number[];
  onActiveWeekdaysChange: (days: number[]) => void;
  occurrenceDays: number[];
  onOccurrenceDaysChange: (days: number[]) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  exhibitions: ExhibitionDraft[];
  onExhibitionsChange: (rows: ExhibitionDraft[]) => void;
  includeOnLeave: boolean;
  onIncludeOnLeaveChange: (value: boolean) => void;
  className?: string;
}

const Note = ({ tone, icon: Icon, children }: { tone: 'muted' | 'danger'; icon?: LucideIcon; children: ReactNode }) => (
  <p className={cn('flex items-start gap-1.5 t-meta font-display', tone === 'danger' ? 'font-medium text-danger' : 'text-text-muted')}>
    {Icon && <Icon size={13} className="mt-0.5 shrink-0" aria-hidden="true" />}
    <span className="min-w-0">{children}</span>
  </p>
);

const startOfToday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

export const BuilderSchedulePanel = ({
  storeIds,
  onStoreIdsChange,
  recurrence,
  onRecurrenceChange,
  startDate,
  onStartDateChange,
  opensTime,
  onOpensTimeChange,
  cutoffTime,
  onCutoffTimeChange,
  lateUntilTime,
  onLateUntilTimeChange,
  activeWeekdays,
  onActiveWeekdaysChange,
  occurrenceDays,
  onOccurrenceDaysChange,
  endDate,
  onEndDateChange,
  exhibitions,
  onExhibitionsChange,
  includeOnLeave,
  onIncludeOnLeaveChange,
  className = '',
}: BuilderSchedulePanelProps) => {
  const { data: stores, isPending: storesPending, isError: storesError, refetch: refetchStores } = useStoresQuery();
  const activeStores = useMemo(() => (stores ?? []).filter((s) => s.isActive !== false), [stores]);
  const chipStores = useMemo(() => {
    const known = new Set((stores ?? []).map((s) => s.id));
    const inactivePicked = (stores ?? []).filter((s) => s.isActive === false && storeIds.includes(s.id));
    const removedPicked = stores ? storeIds.filter((id) => !known.has(id)) : [];
    return [
      ...activeStores.map((s) => ({ id: s.id, name: s.name, detail: [s.code, s.address].filter(Boolean).join(' · '), note: '' })),
      ...inactivePicked.map((s) => ({ id: s.id, name: s.name, detail: [s.code, s.address].filter(Boolean).join(' · '), note: 'inactive' })),
      ...removedPicked.map((id) => ({ id, name: 'Removed store', detail: '', note: 'removed' })),
    ];
  }, [stores, activeStores, storeIds]);
  const hasTimeMismatch = hasScheduleTimeMismatch(opensTime, cutoffTime);
  const isOvernight = isOvernightWindow(opensTime, cutoffTime);
  const offerLate = canOfferLateWindow(recurrence, opensTime, cutoffTime);
  const lateProblem = lateWindowProblem(recurrence, opensTime, cutoffTime, lateUntilTime);
  const isOneTime = recurrence === 'ONE_TIME';
  const hasRoster = exhibitions.length > 0;
  const timed = isTimedRecurrence(recurrence) && !hasRoster;
  const early = earlySentence(recurrence);
  const picker = RECURRENCE_REGISTRY[recurrence].picker;
  const range = useMemo(() => summariseRange(startDate, endDate, activeWeekdays), [startDate, endDate, activeWeekdays]);
  const rangeError = rangeProblem(range);
  const startRoster = () => {
    onActiveWeekdaysChange([0, 1, 2, 3, 4, 5, 6]);
    onIncludeOnLeaveChange(true);
    onExhibitionsChange([{ ...BLANK_EXHIBITION, start: endDate ? startDate : '', end: endDate }]);
  };

  const [storeQuery, setStoreQuery] = useState('');
  const showStoreSearch = chipStores.length > 6;
  const visibleStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return q ? chipStores.filter((s) => `${s.name} ${s.detail}`.toLowerCase().includes(q)) : chipStores;
  }, [chipStores, storeQuery]);

  const toggleStore = (id: string) =>
    onStoreIdsChange(storeIds.includes(id) ? storeIds.filter((s) => s !== id) : [...storeIds, id]);
  const allSelected = activeStores.length > 0 && activeStores.every((s) => storeIds.includes(s.id));

  return (
    <div className={`flex flex-col gap-4 sm:gap-5 ${className}`}>
      <Section
        icon={Store}
        title="Stores"
        hint="Every store you pick gets its own run of this checklist."
        aside={
          <span className="flex shrink-0 items-center gap-2">
            {activeStores.length > 0 && (
              <span className="rounded-full border border-border/60 bg-surface px-2.5 py-1 t-meta font-display font-semibold tabular-nums text-text-secondary">
                {storeIds.length} of {activeStores.length}
              </span>
            )}
            {activeStores.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onStoreIdsChange(allSelected ? [] : activeStores.map((s) => s.id))}
                className="text-primary-700 dark:text-primary-300 pointer-coarse:min-h-11"
              >
                {allSelected ? 'Clear all' : 'Select all'}
              </Button>
            )}
          </span>
        }
      >
        {storesPending ? (
          <div className="flex flex-wrap gap-2" aria-busy="true">
            {['w-28', 'w-36', 'w-24', 'w-32'].map((w, i) => <Skeleton key={i} className={`min-h-11 sm:min-h-8 rounded-full ${w}`} />)}
          </div>
        ) : storesError ? (
          <InlineError message="We couldn't load the stores." onRetry={() => refetchStores()} />
        ) : chipStores.length === 0 ? (
          <span className="t-meta font-display text-text-muted">No stores yet. Add one in People &amp; Teams.</span>
        ) : (
          <div className="flex flex-col gap-3">
            {showStoreSearch && (
              <Input
                label="Search stores"
                labelClassName="sr-only"
                icon={Search}
                value={storeQuery}
                onChange={(e) => setStoreQuery(e.target.value)}
                placeholder="Search by store name, code or address"
              />
            )}
            {visibleStores.length === 0 ? (
              <Note tone="muted">No store matches “{storeQuery.trim()}”.</Note>
            ) : (
              <div role="group" aria-label="Stores that run this checklist" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleStores.map((store) => {
                  const on = storeIds.includes(store.id);
                  return (
                    <button
                      key={store.id}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggleStore(store.id)}
                      className={cn(
                        'flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border p-3 text-left outline-none transition-colors duration-150 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40',
                        on ? 'border-primary-500/60 bg-primary-500/8' : 'border-border/60 bg-surface hover:border-border-hover',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-xl',
                          on ? 'bg-primary-800 text-white' : 'bg-surface-hover text-text-secondary',
                        )}
                        aria-hidden="true"
                      >
                        <Store size={18} strokeWidth={2.25} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="line-clamp-2 t-card font-display font-bold leading-snug text-text">
                          {store.name}
                          {store.note && <span className="font-medium text-text-muted"> ({store.note})</span>}
                        </span>
                        {store.detail && <span className="line-clamp-1 t-meta text-text-muted">{store.detail}</span>}
                      </span>
                      <span
                        className={cn(
                          'flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                          on ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover',
                        )}
                        aria-hidden="true"
                      >
                        {on && <Check size={13} strokeWidth={3.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {storeIds.length === 0 && !storesPending && !storesError && activeStores.length > 0 && (
          <Note tone="muted">Pick at least one store.</Note>
        )}
      </Section>

      <Section icon={Repeat} title="Repeats" hint="How often a new run is created.">
        <div role="radiogroup" aria-label="How often it repeats" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RECURRENCE_OPTIONS.map((opt) => {
            const on = recurrence === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onRecurrenceChange(opt.value)}
                className={cn(
                  'relative flex min-h-24 cursor-pointer flex-col items-start gap-2.5 rounded-xl border p-3 text-left outline-none transition-colors duration-150 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40',
                  on ? 'border-primary-500/60 bg-primary-500/8' : 'border-border/60 bg-surface hover:border-border-hover',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 items-center justify-center rounded-xl',
                    on ? 'bg-primary-800 text-white' : 'bg-surface-hover text-text-secondary',
                  )}
                  aria-hidden="true"
                >
                  <opt.icon size={17} strokeWidth={2.25} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="t-card font-display font-bold text-text">{opt.label}</span>
                  <span className="t-meta text-text-muted">{opt.description}</span>
                </span>
                {on && (
                  <span className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-primary-600 text-white" aria-hidden="true">
                    <Check size={12} strokeWidth={3.5} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Section>

      {recurrence === 'DAILY' && (
        <>
          <Section
            icon={CalendarDays}
            title="Days it runs each week"
            hint="Leave a weekday off and no checklist is created that day."
            aside={<span className="shrink-0 rounded-full border border-border/60 bg-surface px-2.5 py-1 t-meta font-display font-semibold text-text-secondary">{formatWeekdays(activeWeekdays)}</span>}
          >
            <div role="group" aria-label="Quick day sets" className="flex flex-wrap gap-1.5">
              {WEEKDAY_PRESETS.map((preset) => (
                <ToggleChip key={preset.label} on={sameDays(activeWeekdays, preset.days)} onClick={() => onActiveWeekdaysChange(preset.days)}>
                  {preset.label}
                </ToggleChip>
              ))}
            </div>
            <WeekdayPicker value={activeWeekdays} onChange={onActiveWeekdaysChange} minSelected={1} aria-label="Days this checklist runs" />
            <p className="hidden sm:block t-meta font-display text-text-muted">
              People’s own week-off days are skipped too.
            </p>
          </Section>

          <Section
            icon={Plane}
            title="Exhibition or event"
            hint="Optional. Set a last day and it stops by itself. Nothing to switch off afterwards."
          >
            {hasRoster ? (
              <>
                <Note tone="muted" icon={Info}>
                  Staff get one checklist for each exhibition, open from its first to its last day. Answers stay as they are across the run. The next exhibition starts a fresh one, and earlier ones stay in history.
                </Note>
                <ExhibitionRoster rows={exhibitions} onChange={onExhibitionsChange} activeWeekdays={activeWeekdays} />
                <div className="w-fit">
                  <Button variant="ghost" size="sm" onClick={() => onExhibitionsChange([])}>
                    <X size={14} aria-hidden="true" />
                    Back to one exhibition
                  </Button>
                </div>
              </>
            ) : (
              <>
              <div className="grid grid-cols-1 gap-3 sm:max-w-sm">
                <Field label="Last day">
                  <div>
                    <DatePicker
                      value={parseDateStr(endDate)}
                      onChange={(d) => onEndDateChange(d ? toDateStr(d) : '')}
                      minDate={parseDateStr(startDate) ?? undefined}
                      placeholder="No last day, keeps repeating"
                      className="w-full"
                      triggerClassName="w-full"
                    />
                  </div>
                </Field>
              </div>
              <div role="group" aria-label="Exhibition quick setup" className="flex flex-wrap gap-1.5">
                {[3, 4, 5].map((n) => (
                  <ToggleChip
                    key={n}
                    on={!!startDate && endDate === addDays(startDate, n - 1)}
                    disabled={!startDate}
                    onClick={() => { onEndDateChange(addDays(startDate, n - 1)); onActiveWeekdaysChange([0, 1, 2, 3, 4, 5, 6]); onIncludeOnLeaveChange(true); }}
                  >
                    {n}-day exhibition
                  </ToggleChip>
                ))}
              </div>
                <div className="w-fit">
                  <Button variant="outline" size="sm" onClick={startRoster}>
                    <ListPlus size={14} aria-hidden="true" />
                    Plan several exhibitions
                  </Button>
                </div>
              </>
            )}
            <div className="flex flex-col gap-1.5">
              <div className="w-fit">
                <ToggleChip tone="info" on={includeOnLeave} onClick={() => onIncludeOnLeaveChange(!includeOnLeave)}>
                  {includeOnLeave ? <Check size={13} strokeWidth={2.75} /> : <Plane size={13} />}
                  Staff on leave or travel still fill it
                </ToggleChip>
              </div>
              <Note tone="muted">
                {includeOnLeave
                  ? 'People on approved leave, including travel, still get this checklist. Use it for staff away at the exhibition.'
                  : 'People on approved leave are skipped on those days.'}
              </Note>
            </div>
            {!hasRoster && rangeError && <Note tone="danger" icon={AlertCircle}>{rangeError}</Note>}
            {!hasRoster && range.status === 'ok' && (
              <div aria-label="Exhibition run days" className="flex flex-col gap-2 rounded-xl border border-border/60 bg-surface-hover/40 p-3">
                <span className="t-meta font-display font-semibold text-text">
                  {range.runDays} {range.runDays === 1 ? 'run day' : 'run days'}
                  <span className="font-medium text-text-muted"> across {range.span} {range.span === 1 ? 'day' : 'days'}</span>
                </span>
                {range.months.map((month) => (
                  <div key={month.key} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-20 shrink-0 t-meta font-display font-semibold text-text-secondary">{month.label}</span>
                    {month.days.map((day) => (
                      <span key={day} className="inline-flex min-w-8 items-center justify-center rounded-md border border-border/60 bg-surface px-1.5 py-0.5 t-meta font-display font-semibold tabular-nums text-text">{day}</span>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      {picker && (
        <Section
          icon={picker === 'weekdays' ? CalendarDays : CalendarCheck}
          title={picker === 'weekdays' ? 'Two days a week' : 'Two dates a month'}
          hint={picker === 'weekdays' ? 'Pick the two weekdays it runs. Picking a third replaces the oldest.' : 'Pick the two dates it runs. On shorter months the 29th to 31st use the last day.'}
          aside={<span className="shrink-0 rounded-full border border-border/60 bg-surface px-2.5 py-1 t-meta font-display font-semibold text-text-secondary">{pickedChip(recurrence, occurrenceDays)}</span>}
        >
          {picker === 'weekdays' ? (
            <WeekdayPicker value={occurrenceDays} onChange={onOccurrenceDaysChange} maxSelected={PICKER_SIZE} aria-label="The two weekdays this checklist runs" />
          ) : (
            <MonthDayPicker value={occurrenceDays} onChange={onOccurrenceDaysChange} maxSelected={PICKER_SIZE} aria-label="The two dates of the month this checklist runs" />
          )}
          {occurrenceDays.length !== PICKER_SIZE && <Note tone="danger">Pick exactly {PICKER_SIZE}.</Note>}
        </Section>
      )}

      <Section
        icon={Clock}
        title={isOneTime ? 'When' : timed ? 'Starts & open hours' : 'Starts'}
        hint={timed ? 'Pick a start date, then set when staff can fill it in.' : 'Pick the date the first run begins.'}
      >
        {timed && (
        <div className="flex flex-col gap-2">
          <span className="t-meta font-display font-semibold text-text-secondary">Quick windows</span>
          <div role="group" aria-label="Quick time windows" className="flex flex-wrap gap-1.5">
            {QUICK_WINDOWS.map((w) => {
              const wantedLate = recurrence === 'DAILY' ? w.late : '';
              const on = opensTime === w.opens && cutoffTime === w.closes && (lateUntilTime === wantedLate || (wantedLate === '' && !offerLate));
              return (
                <ToggleChip
                  key={w.label}
                  on={on}
                  onClick={() => { onOpensTimeChange(w.opens); onCutoffTimeChange(w.closes); onLateUntilTimeChange(wantedLate); }}
                >
                  {on ? <Check size={14} strokeWidth={2.75} /> : <w.icon size={14} className="text-text-light" />}
                  {w.label}
                </ToggleChip>
              );
            })}
          </div>
        </div>
        )}

        <div className={cn('grid grid-cols-1 gap-3', timed ? cn('sm:grid-cols-2', offerLate ? 'lg:grid-cols-4' : 'lg:grid-cols-3') : 'sm:max-w-sm')}>
          <Field label={isOneTime ? 'Due date' : 'Start date'} hint={hasRoster ? 'Set by the first exhibition' : startDateHint(recurrence, startDate)}>
            <DatePicker
              value={parseDateStr(startDate)}
              onChange={(d) => onStartDateChange(d ? toDateStr(d) : '')}
              minDate={isOneTime ? startOfToday() : undefined}
              disabled={hasRoster}
              placeholder={isOneTime ? 'Pick the due date' : 'Pick a start date'}
              className="w-full"
              triggerClassName="w-full"
            />
          </Field>
          {timed && (
            <Field label="Opens">
              <TimePicker popover label="Opens" value={opensTime} onChange={onOpensTimeChange} placeholder="Any time" />
            </Field>
          )}
          {timed && (
            <Field label="Closes">
              <TimePicker popover label="Closes" value={cutoffTime} onChange={onCutoffTimeChange} placeholder="Any time" />
            </Field>
          )}
          {offerLate && (
            <Field label="Late until">
              <TimePicker popover label="Late until" value={lateUntilTime} onChange={onLateUntilTimeChange} placeholder="None" />
            </Field>
          )}
        </div>

        {!timed && !hasRoster && (
          <Note tone="muted" icon={Info}>
            A {RECURRENCE_REGISTRY[recurrence].label.toLowerCase()} checklist shows to staff {RECURRENCE_REGISTRY[recurrence].leadDays} days before its date and is due at the end of that day, so it has no opening hours and no late window. Hours are only for daily and one-time checklists.
          </Note>
        )}
        {timed && !hasTimeMismatch && <WindowTimeline opensTime={opensTime} cutoffTime={cutoffTime} lateUntilTime={offerLate ? lateUntilTime : ''} />}
        {timed && offerLate && !lateUntilTime && (
          <Note tone="muted" icon={Hourglass}>
            Optional: staff who miss the closing time can still fill it in until the late time. It counts as filled late.
          </Note>
        )}
        {timed && offerLate && lateUntilTime && !lateProblem && (
          <Note tone="muted" icon={Hourglass}>
            After {cutoffTime} staff see a red reminder and can fill it in until {lateUntilTime}. It counts as filled late.
          </Note>
        )}
        {timed && lateProblem && <Note tone="danger" icon={AlertCircle}>{lateProblem}</Note>}
        {!startDate && <Note tone="muted">Pick a start date to continue.</Note>}
        {!timed ? null : hasTimeMismatch ? (
          <Note tone="danger" icon={AlertCircle}>Opening and closing can’t be the same time.</Note>
        ) : isOvernight ? (
          <Note tone="muted" icon={Moon}>Overnight: closes at {cutoffTime} the next morning.</Note>
        ) : null}
      </Section>

      <section aria-label="Schedule summary" className="rounded-2xl border border-primary-500/25 bg-primary-500/[0.06] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-800 text-white" aria-hidden="true">
            <CalendarCheck size={18} strokeWidth={2.25} />
          </span>
          <span className="t-card font-display font-bold text-text">How it will run</span>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          <li className="flex items-start gap-2 t-card font-display font-semibold text-text">
            <Repeat size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
            {hasRoster ? 'One run per exhibition' : repeatSentence(recurrence, startDate, formatWeekdays(activeWeekdays))}
          </li>
          {recurrence === 'DAILY' && hasRoster && (
            <li className="flex items-start gap-2 t-card font-display font-medium text-text-secondary">
              <CalendarRange size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
              {rosterSentence(exhibitions, activeWeekdays)}
            </li>
          )}
          {recurrence === 'DAILY' && !hasRoster && endDate && (
            <li className="flex items-start gap-2 t-card font-display font-medium text-text-secondary">
              <CalendarRange size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
              Stops after {parseDateStr(endDate)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
            </li>
          )}
          <li className="flex items-start gap-2 t-card font-display font-medium text-text-secondary">
            <Clock size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
            {hasRoster ? 'Open from the first to the last day of each exhibition' : timed ? windowSentence(opensTime, cutoffTime, isOvernight) : 'Due at the end of the day'}
          </li>
          <li className="flex items-start gap-2 t-card font-display font-medium text-text-secondary">
            <Store size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
            {storeIds.length === 0 ? 'No store picked yet' : `${storeIds.length} ${storeIds.length === 1 ? 'store' : 'stores'}, one run each`}
          </li>
          {includeOnLeave && (
            <li className="flex items-start gap-2 t-card font-display font-medium text-text-secondary">
              <Plane size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
              People on leave or travel still fill it
            </li>
          )}
          {early && (
            <li className="flex items-start gap-2 t-card font-display font-medium text-text-secondary">
              <Eye size={15} className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden="true" />
              {early}
            </li>
          )}
        </ul>
      </section>
    </div>
  );
};
