import { useCallback, useMemo, useState } from 'react';
import { BriefcaseBusiness, CalendarOff, Plus, Trash2 } from 'lucide-react';
import { Button, CardMenu, COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, useConfirm } from '../../../components';
import type { ExtraWorkingDay, ExtraWorkingDayScope } from '../../../api/extraWorkingDays';
import { departmentPickNames } from '../../departments/departmentPicks';
import { useAssignableUsersQuery, useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { DayCard } from './DayCard';
import { ExtraWorkingDayForm } from './ExtraWorkingDayForm';
import { useDeleteExtraWorkingDayMutation, useExtraWorkingDaysQuery } from './hook';
import { asUtc, FULL_DAY } from './holidayDates';

const NAMES_SHOWN = 3;
const SCOPE_UNIT: Record<Exclude<ExtraWorkingDayScope, 'ALL'>, string> = { DEPARTMENT: 'departments', STORE: 'stores', PEOPLE: 'people' };

const listNames = (names: string[]) =>
  names.length > NAMES_SHOWN ? `${names.slice(0, NAMES_SHOWN).join(', ')} +${names.length - NAMES_SHOWN} more` : names.join(', ');

/** Sunday overtime and other days people work although they are normally off. */
export const ExtraWorkingDaysSection = ({ year, today, holidayNames }: { year: number; today: string; holidayNames: ReadonlyMap<string, string> }) => {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const { data: days, isPending, isError, refetch } = useExtraWorkingDaysQuery(year);
  const { mutate: remove, isPending: removing } = useDeleteExtraWorkingDayMutation();
  const { data: departments = [] } = useDepartmentsQuery();
  const { data: stores = [] } = useStoresQuery();
  const { data: people = [] } = useAssignableUsersQuery();

  const nameOf = useMemo(() => new Map<string, string>([
    ...stores.map((s) => [s.id, s.name] as const),
    ...people.map((u) => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()] as const),
  ]), [stores, people]);
  const whoOf = useCallback((d: ExtraWorkingDay) => {
    if (d.scope === 'ALL') return 'Everyone works';
    const names = d.scope === 'DEPARTMENT' ? departmentPickNames(d.targetIds, departments) : d.targetIds.flatMap((id) => nameOf.get(id) ?? []);
    return names.length ? listNames(names) : `${d.targetIds.length} ${SCOPE_UNIT[d.scope]}`;
  }, [departments, nameOf]);

  const sorted = useMemo(() => {
    const byDate = [...(days ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    return [...byDate.filter((d) => d.date >= today), ...byDate.filter((d) => d.date < today).reverse()];
  }, [days, today]);

  const askRemove = async (day: ExtraWorkingDay) => {
    const ok = await confirm({
      title: `Remove the extra working day on ${FULL_DAY.format(asUtc(day.date))}?`,
      description: day.date >= today
        ? "It becomes a normal day off again. Checklists for that day that nobody started are taken off people's lists."
        : 'It is in the past, so it only comes off the list.',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (ok) remove(day.id);
  };

  return (
    <section aria-labelledby="extra-days-heading" className="flex flex-col gap-3 border-t border-border/60 pt-4 sm:pt-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="extra-days-heading" className="t-section font-display font-bold text-text">Extra working days</h2>
          <p className="t-meta text-text-muted max-sm:hidden">Sunday overtime and other days people work although they are normally off.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)} className="shrink-0 pointer-coarse:min-h-11">
          <Plus aria-hidden />
          Add days
        </Button>
      </div>

      {isError && <InlineError message="We couldn't load the extra working days." onRetry={() => refetch()} />}
      {!isError && isPending && <div className={COMPACT_GRID}>{[0, 1].map((i) => <CompactCardSkeleton key={i} square facts={2} score={false} footer={false} />)}</div>}
      {!isError && !isPending && sorted.length === 0 && (
        <EmptyState size="compact" icon={BriefcaseBusiness} title={`No extra working days in ${year}`} description="Add one when people work on a day that is normally off." />
      )}
      {!isError && sorted.length > 0 && (
        <ul className={COMPACT_GRID}>
          {sorted.map((d) => {
            const holiday = holidayNames.get(d.date);
            return (
              <li key={d.id} className="grid min-w-0">
                <DayCard
                  date={d.date}
                  today={today}
                  title={d.reason}
                  tone="success"
                  facts={[
                    { icon: BriefcaseBusiness, tone: 'bg-success', label: whoOf(d) },
                    ...(holiday ? [{ icon: CalendarOff, tone: 'bg-solid-muted', label: `On ${holiday}` }] : []),
                  ]}
                  menu={(
                    <CardMenu
                      name={d.reason}
                      disabled={removing}
                      items={[{ label: 'Remove day', icon: Trash2, variant: 'destructive', onClick: () => void askRemove(d) }]}
                    />
                  )}
                />
              </li>
            );
          })}
        </ul>
      )}
      {adding && <ExtraWorkingDayForm today={today} holidayNames={holidayNames} onClose={() => setAdding(false)} />}
    </section>
  );
};
