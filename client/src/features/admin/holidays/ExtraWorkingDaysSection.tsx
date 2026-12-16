import { memo, useCallback, useMemo, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, CalendarOff, CalendarPlus, ChevronDown, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilterChip, Button, DatePicker, EmptyState, IconChip, InlineError, Input, PANEL_CLASS, Skeleton, ToggleChip } from '../../../components';
import { UserMultiSelect } from '../../../components/userMultiSelect/UserMultiSelect';
import { useConfirm } from '@/components/confirmDialog';
import { PeriodTabControl } from '../../dashboard/PeriodTabControl';
import { useAssignableUsersQuery, useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { useCreateExtraWorkingDayMutation, useDeleteExtraWorkingDayMutation, useExtraWorkingDaysQuery } from './hook';
import type { ExtraWorkingDay, ExtraWorkingDayScope } from '../../../api/extraWorkingDays';
import { DateBadge } from './DateBadge';
import { asUtc, DELETE_BUTTON_CLASS, FIELD_LABEL, fromDateKey, FULL_DAY, INPUT_LABEL, ROW_CLASS, SHORT_DAY, toDateKey, utcKey, WEEKDAY } from './holidayDates';

const SCOPES: readonly ExtraWorkingDayScope[] = ['ALL', 'DEPARTMENT', 'STORE', 'PEOPLE'];
const SCOPE_LABEL: Record<ExtraWorkingDayScope, string> = { ALL: 'Everyone', DEPARTMENT: 'Departments', STORE: 'Stores', PEOPLE: 'People' };
const CHIP_SCOPES = ['DEPARTMENT', 'STORE'] as const;
const MAX_DATES = 31;
const NAMES_SHOWN = 3;

const sundaysFrom = (today: string, untilMonthEnd: boolean): string[] => {
  const start = asUtc(today);
  const first = new Date(start);
  first.setUTCDate(start.getUTCDate() + ((7 - start.getUTCDay()) % 7));
  if (!untilMonthEnd) return [utcKey(first)];
  const out: string[] = [];
  for (const d = new Date(first); d.getUTCMonth() === start.getUTCMonth(); d.setUTCDate(d.getUTCDate() + 7)) out.push(utcKey(d));
  return out;
};

const listNames = (names: string[]) =>
  names.length > NAMES_SHOWN ? `${names.slice(0, NAMES_SHOWN).join(', ')} +${names.length - NAMES_SHOWN} more` : names.join(', ');

const SCOPE_UNIT: Record<Exclude<ExtraWorkingDayScope, 'ALL'>, string> = { DEPARTMENT: 'departments', STORE: 'stores', PEOPLE: 'people' };

const ExtraDayRow = memo(({ day, who, holidayName, today, onDelete, busy }: { day: ExtraWorkingDay; who: string; holidayName?: string; today: string; onDelete: (d: ExtraWorkingDay) => void; busy: boolean }) => {
  const date = asUtc(day.date);
  const past = day.date < today;
  return (
    <li className={ROW_CLASS}>
      <DateBadge date={date} tone={past ? 'muted' : 'success'} past={past} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cn('t-card font-display font-semibold leading-snug', past ? 'text-text-muted' : 'text-text')}>{day.reason}</p>
        <p className="t-meta text-text-muted">{WEEKDAY.format(date)} · {who}</p>
        {holidayName && <IconChip icon={CalendarOff} tone="bg-primary-600" label={`Also ${holidayName}: only these people work`} className="self-start" />}
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onDelete(day)}
        disabled={busy}
        aria-label={`Remove the extra working day on ${FULL_DAY.format(date)}`}
        className={DELETE_BUTTON_CLASS}
      >
        <Trash2 size={16} aria-hidden />
      </Button>
    </li>
  );
});
ExtraDayRow.displayName = 'ExtraDayRow';

export const ExtraWorkingDaysSection = ({ year, today, holidayNames }: { year: number; today: string; holidayNames: ReadonlyMap<string, string> }) => {
  const confirm = useConfirm();
  const [formOpen, setFormOpen] = useState(false);
  const [dates, setDates] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [scope, setScope] = useState<ExtraWorkingDayScope>('ALL');
  const [targetIds, setTargetIds] = useState<string[]>([]);

  const { data: days, isPending, isError, refetch } = useExtraWorkingDaysQuery(year);
  const create = useCreateExtraWorkingDayMutation();
  const { mutate: remove, isPending: removing } = useDeleteExtraWorkingDayMutation();
  const { data: departments = [] } = useDepartmentsQuery();
  const { data: stores = [] } = useStoresQuery();
  const { data: people = [] } = useAssignableUsersQuery();

  const nameOf = useMemo(() => new Map<string, string>([
    ...departments.map((d) => [d.id, d.name] as const),
    ...stores.map((s) => [s.id, s.name] as const),
    ...people.map((u) => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()] as const),
  ]), [departments, stores, people]);
  const whoOf = useCallback((d: ExtraWorkingDay) => {
    if (d.scope === 'ALL') return 'Everyone works';
    const names = d.targetIds.map((id) => nameOf.get(id)).filter((n): n is string => !!n);
    if (names.length) return listNames(names);
    return `${d.targetIds.length} ${SCOPE_UNIT[d.scope]}`;
  }, [nameOf]);

  const sorted = useMemo(() => [...(days ?? [])].sort((a, b) => a.date.localeCompare(b.date)), [days]);
  const chipOptions: Record<(typeof CHIP_SCOPES)[number], { id: string; name: string; isActive?: boolean }[]> = { DEPARTMENT: departments, STORE: stores };
  const toggle = (id: string) => setTargetIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const addDates = (more: string[]) => setDates((current) => [...new Set([...current, ...more.filter((d) => d >= today)])].sort().slice(0, MAX_DATES));
  const nextSunday = useMemo(() => sundaysFrom(today, false), [today]);
  const sundaysThisMonth = useMemo(() => sundaysFrom(today, true), [today]);
  const canSave = dates.length > 0 && !!reason.trim() && (scope === 'ALL' || targetIds.length > 0);
  const reset = () => { setDates([]); setReason(''); setScope('ALL'); setTargetIds([]); setFormOpen(false); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    create.mutate({ dates, reason: reason.trim(), scope, targetIds: scope === 'ALL' ? [] : targetIds }, { onSuccess: reset });
  };

  const handleDelete = useCallback(async (day: ExtraWorkingDay) => {
    const label = FULL_DAY.format(asUtc(day.date));
    const ok = await confirm({
      title: `Remove the extra working day on ${label}?`,
      description: day.date >= today
        ? "It becomes a normal day off again. Checklists for that day that nobody started are taken off people's lists."
        : 'It is in the past, so it only comes off the list.',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (ok) remove(day.id);
  }, [confirm, remove, today]);

  return (
    <section aria-labelledby="extra-days-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="extra-days-heading" className="t-section font-display font-bold text-text">Extra working days</h2>
          <p className="t-meta text-text-muted">Sunday overtime and other days people work although they are normally off, even on a holiday. Their checklists run that day; everyone else stays off.</p>
        </div>
        <Button type="button" variant={formOpen ? 'outline' : 'primary'} size="sm" onClick={() => setFormOpen((v) => !v)} aria-expanded={formOpen} aria-controls="extra-day-form" className="gap-1.5 pointer-coarse:min-h-11">
          <BriefcaseBusiness size={14} aria-hidden />
          Add extra working days
          <ChevronDown size={14} aria-hidden className={cn('transition-transform duration-200', formOpen && 'rotate-180')} />
        </Button>
      </div>

      {formOpen && (
        <form id="extra-day-form" onSubmit={submit} className={cn(PANEL_CLASS, 'flex flex-col gap-4 p-4 sm:p-5')}>
          <div className="flex flex-col gap-2">
            <span id="extra-day-date-label" className={FIELD_LABEL}>Dates</span>
            <div role="group" aria-labelledby="extra-day-date-label" className="flex flex-wrap items-center gap-2">
              <div className="w-full sm:w-56">
                <DatePicker value={null} onChange={(d) => d && addDates([toDateKey(d)])} placeholder="Add a date" minDate={fromDateKey(today)} triggerClassName="h-11 rounded-xl" />
              </div>
              <Button type="button" variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => addDates(nextSunday)}>
                <CalendarPlus size={14} aria-hidden />
                Next Sunday
              </Button>
              {sundaysThisMonth.length > 1 && (
                <Button type="button" variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => addDates(sundaysThisMonth)}>
                  <CalendarPlus size={14} aria-hidden />
                  Every Sunday left this month ({sundaysThisMonth.length})
                </Button>
              )}
            </div>
            {dates.length > 0 ? (
              <div className="flex flex-wrap gap-2" aria-label="Picked dates">
                {dates.map((d) => (
                  <AppliedFilterChip
                    key={d}
                    label={holidayNames.has(d) ? `${SHORT_DAY.format(asUtc(d))} (${holidayNames.get(d)})` : SHORT_DAY.format(asUtc(d))}
                    onRemove={() => setDates((current) => current.filter((x) => x !== d))}
                  />
                ))}
              </div>
            ) : (
              <p className="t-meta text-text-muted">Pick one or more days. Each one gets its own entry.</p>
            )}
          </div>

          <Input
            id="extra-day-reason"
            label="Reason"
            labelClassName={INPUT_LABEL}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={100}
            placeholder="e.g. Diwali stock overtime"
            className="h-11"
          />

          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Who works</span>
            <PeriodTabControl value={scope} options={SCOPES} labels={SCOPE_LABEL} onChange={(next) => { setScope(next); setTargetIds([]); }} fill />
          </div>

          {CHIP_SCOPES.filter((chipScope) => chipScope === scope).map((chipScope) => (
            <div key={chipScope} role="group" aria-label={SCOPE_LABEL[chipScope]} className="flex flex-wrap gap-2">
              {chipOptions[chipScope].filter((o) => o.isActive !== false).map((o) => <ToggleChip key={o.id} on={targetIds.includes(o.id)} onClick={() => toggle(o.id)}>{o.name}</ToggleChip>)}
            </div>
          ))}
          {scope === 'PEOPLE' && <UserMultiSelect selected={targetIds} onChange={setTargetIds} departments={departments} />}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-4">
            <Button type="button" variant="ghost" size="sm" onClick={reset} className="pointer-coarse:h-11">Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={!canSave} isLoading={create.isPending} className="pointer-coarse:h-11">
              {dates.length > 1 ? `Add ${dates.length} extra working days` : 'Add extra working day'}
            </Button>
          </div>
        </form>
      )}

      {isError && <InlineError message="We couldn't load the extra working days." onRetry={() => refetch()} />}
      {!isError && isPending && <div className="flex flex-col gap-2">{[0, 1].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>}
      {!isError && !isPending && sorted.length === 0 && (
        <EmptyState size="compact" icon={BriefcaseBusiness} title={`No extra working days in ${year}`} description="Add one when people work on a day that is normally off. Next Sunday is one tap away." />
      )}
      {!isError && sorted.length > 0 && (
        <ul className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
          {sorted.map((d) => <ExtraDayRow key={d.id} day={d} who={whoOf(d)} holidayName={holidayNames.get(d.date)} today={today} onDelete={handleDelete} busy={removing} />)}
        </ul>
      )}
    </section>
  );
};
