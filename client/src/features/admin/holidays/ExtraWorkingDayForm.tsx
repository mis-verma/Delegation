import { useMemo, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, CalendarPlus } from 'lucide-react';
import { AppliedFilterChip, Button, DatePicker, Input, Modal, ToggleChip, UserMultiSelect } from '../../../components';
import type { ExtraWorkingDayScope } from '../../../api/extraWorkingDays';
import { PeriodTabControl } from '../../dashboard/PeriodTabControl';
import { DepartmentsPicker } from '../../departments/DepartmentsPicker';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { useCreateExtraWorkingDayMutation } from './hook';
import { asUtc, fromDateKey, SHORT_DAY, sundaysFrom, toDateKey } from './holidayDates';

const SCOPES: readonly ExtraWorkingDayScope[] = ['ALL', 'DEPARTMENT', 'STORE', 'PEOPLE'];
const SCOPE_LABEL: Record<ExtraWorkingDayScope, string> = { ALL: 'Everyone', DEPARTMENT: 'Departments', STORE: 'Stores', PEOPLE: 'People' };
const MAX_DATES = 31;

interface ExtraWorkingDayFormProps {
  today: string;
  holidayNames: ReadonlyMap<string, string>;
  onClose: () => void;
}

export const ExtraWorkingDayForm = ({ today, holidayNames, onClose }: ExtraWorkingDayFormProps) => {
  const [dates, setDates] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [scope, setScope] = useState<ExtraWorkingDayScope>('ALL');
  const [targetIds, setTargetIds] = useState<string[]>([]);
  const create = useCreateExtraWorkingDayMutation();
  const { data: departments = [] } = useDepartmentsQuery();
  const { data: stores = [] } = useStoresQuery();

  const nextSunday = useMemo(() => sundaysFrom(today, false), [today]);
  const sundaysThisMonth = useMemo(() => sundaysFrom(today, true), [today]);
  const addDates = (more: string[]) => setDates((current) => [...new Set([...current, ...more.filter((d) => d >= today)])].sort().slice(0, MAX_DATES));
  const toggle = (id: string) => setTargetIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const ready = dates.length > 0 && !!reason.trim() && (scope === 'ALL' || targetIds.length > 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || create.isPending) return;
    create.mutate({ dates, reason: reason.trim(), scope, targetIds: scope === 'ALL' ? [] : targetIds }, { onSuccess: onClose });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      draggable
      dirty={(dates.length > 0 || !!reason.trim()) && !create.isPending}
      icon={<BriefcaseBusiness className="size-5" />}
      title="Add extra working days"
      description="Checklists run that day for the people you pick. Everyone else stays off."
      hideDescriptionOnPhone
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>Cancel</Button>
          <Button type="submit" form="extra-day-form" disabled={!ready} isLoading={create.isPending}>{dates.length > 1 ? `Add ${dates.length} days` : 'Add day'}</Button>
        </>
      )}
    >
      <form id="extra-day-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div role="group" aria-labelledby="extra-day-date-label" className="flex flex-col gap-1.5">
          <span id="extra-day-date-label" className="t-label">Dates</span>
          <DatePicker value={null} onChange={(d) => d && addDates([toDateKey(d)])} placeholder="Add a date" minDate={fromDateKey(today)} />
          <div className="flex flex-wrap gap-2">
            {dates.map((d) => (
              <AppliedFilterChip
                key={d}
                label={holidayNames.has(d) ? `${SHORT_DAY.format(asUtc(d))} (${holidayNames.get(d)})` : SHORT_DAY.format(asUtc(d))}
                onRemove={() => setDates((current) => current.filter((x) => x !== d))}
              />
            ))}
            {!nextSunday.every((d) => dates.includes(d)) && (
              <Button type="button" variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => addDates(nextSunday)}>
                <CalendarPlus aria-hidden />
                Next Sunday
              </Button>
            )}
            {sundaysThisMonth.length > 1 && !sundaysThisMonth.every((d) => dates.includes(d)) && (
              <Button type="button" variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => addDates(sundaysThisMonth)}>
                <CalendarPlus aria-hidden />
                Every Sunday this month ({sundaysThisMonth.length})
              </Button>
            )}
          </div>
        </div>

        <Input id="extra-day-reason" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100} placeholder="e.g. Diwali stock overtime" autoComplete="off" />

        <div className="flex flex-col gap-1.5">
          <span className="t-label">Who works</span>
          <PeriodTabControl value={scope} options={SCOPES} labels={SCOPE_LABEL} shortLabels={{ ALL: 'All', DEPARTMENT: 'Depts' }} onChange={(next) => { setScope(next); setTargetIds([]); }} fill />
        </div>
        {scope === 'DEPARTMENT' && <DepartmentsPicker title="Departments that work" selected={targetIds} onChange={setTargetIds} />}
        {scope === 'STORE' && (
          <div role="group" aria-label="Stores" className="flex flex-wrap gap-2">
            {stores.filter((s) => s.isActive !== false).map((s) => <ToggleChip key={s.id} on={targetIds.includes(s.id)} onClick={() => toggle(s.id)}>{s.name}</ToggleChip>)}
          </div>
        )}
        {scope === 'PEOPLE' && <UserMultiSelect all growOnPhone selected={targetIds} onChange={setTargetIds} departments={departments} />}
      </form>
    </Modal>
  );
};
