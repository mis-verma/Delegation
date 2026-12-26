import { useState, type FormEvent } from 'react';
import { CalendarOff, CalendarPlus, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Collapse, DatePicker, Input, Modal, RadioCards, useConfirm, type RadioCardOption } from '../../../components';
import type { Holiday } from '../../../api/holidays';
import { DepartmentsPicker } from '../../departments/DepartmentsPicker';
import { FormField } from '../users/FormField';
import { previewHolidayClears, useCreateHolidayMutation, useCreateHolidaysMutation, useUpdateHolidayMutation } from './hook';
import { asUtc, datesBetween, fromDateKey, FULL_DAY, holidayClearsText, toDateKey } from './holidayDates';

type Who = 'nobody' | 'some';

const WHO: readonly RadioCardOption<Who>[] = [
  { value: 'nobody', label: 'Everyone off', icon: CalendarOff, tone: 'bg-solid-muted' },
  { value: 'some', label: 'Some work', icon: Store, tone: 'bg-success-strong' },
];

const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));

interface HolidayFormProps {
  /** The holiday being changed. Its date stays. */
  holiday?: Holiday;
  /** Dates that are holidays already. */
  taken: ReadonlySet<string>;
  today: string;
  /** Who worked on the last holiday the store stayed open, offered first. */
  usualDepartmentIds: readonly string[];
  onClose: () => void;
}

export const HolidayForm = ({ holiday, taken, today, usualDepartmentIds, onClose }: HolidayFormProps) => {
  const confirm = useConfirm();
  const createOne = useCreateHolidayMutation();
  const createMany = useCreateHolidaysMutation();
  const update = useUpdateHolidayMutation();
  const savedIds = holiday?.openDepartmentIds ?? [];

  const [date, setDate] = useState(holiday?.date ?? '');
  const [endDate, setEndDate] = useState('');
  const [name, setName] = useState(holiday?.name ?? '');
  const [who, setWho] = useState<Who>(savedIds.length ? 'some' : 'nobody');
  const [departmentIds, setDepartmentIds] = useState<string[]>(savedIds);
  const [checking, setChecking] = useState(false);

  const dates = !date ? [] : endDate > date ? datesBetween(date, endDate) : [date];
  const openDepartmentIds = who === 'some' ? departmentIds : [];
  const title = name.trim();
  const saving = checking || createOne.isPending || createMany.isPending || update.isPending;
  const dirty = holiday ? title !== holiday.name || !sameIds(openDepartmentIds, savedIds) : !!(date || title);
  const ready = dates.length > 0 && !!title && (who === 'nobody' || departmentIds.length > 0) && dirty;

  const pickDate = (next: Date | null) => {
    const key = next ? toDateKey(next) : '';
    setDate(key);
    if (!key || endDate < key) setEndDate('');
  };
  const pickWho = (next: Who) => {
    setWho(next);
    if (next === 'some' && !departmentIds.length) setDepartmentIds([...usualDepartmentIds]);
  };

  /** Today and past days may have checklists on them already, so the ones that would go are counted first. */
  const confirmClears = async (): Promise<boolean> => {
    const started = holiday
      ? (holiday.date <= today && !sameIds(openDepartmentIds, savedIds) ? [holiday.date] : [])
      : dates.filter((d) => d <= today && !taken.has(d));
    if (!started.length) return true;
    setChecking(true);
    try {
      const description = holidayClearsText(await previewHolidayClears(started, openDepartmentIds));
      return !description || await confirm({ title: `Save ${title}?`, description, confirmLabel: 'Save holiday', cancelLabel: 'Go back', variant: 'danger' });
    } catch {
      toast.error("Couldn't check that date. Try again.");
      return false;
    } finally {
      setChecking(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || saving || !(await confirmClears())) return;
    const done = { onSuccess: onClose };
    if (holiday) update.mutate({ id: holiday.id, name: title, openDepartmentIds }, done);
    else if (dates.length === 1) createOne.mutate({ date, name: title, openDepartmentIds }, done);
    else createMany.mutate(dates.map((d) => ({ date: d, name: title, openDepartmentIds })), done);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      draggable
      dirty={dirty && !saving}
      icon={<CalendarPlus className="size-5" />}
      title={holiday ? 'Edit holiday' : 'Add a holiday'}
      description={holiday ? FULL_DAY.format(asUtc(holiday.date)) : 'Repeating checklists stop that day, so nobody misses one.'}
      hideDescriptionOnPhone={!holiday}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="holiday-form" disabled={!ready} isLoading={saving}>
            {holiday ? 'Save changes' : dates.length > 1 ? `Add ${dates.length} days` : 'Add holiday'}
          </Button>
        </>
      )}
    >
      <form id="holiday-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Input id="holiday-name" label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="e.g. Diwali" autoComplete="off" />
        {!holiday && (
          <div className="grid grid-cols-1 gap-4 min-[22rem]:grid-cols-2 min-[22rem]:gap-3">
            <div role="group" aria-labelledby="holiday-date-label" className="flex min-w-0 flex-col gap-1.5">
              <span id="holiday-date-label" className="t-label">Date</span>
              <DatePicker value={date ? fromDateKey(date) : null} onChange={pickDate} placeholder="Pick a date" />
            </div>
            <div role="group" aria-labelledby="holiday-end-label" className="flex min-w-0 flex-col gap-1.5">
              <span id="holiday-end-label" className="t-label">Last day <span className="font-normal">(optional)</span></span>
              <DatePicker value={endDate ? fromDateKey(endDate) : null} onChange={(d) => setEndDate(d ? toDateKey(d) : '')} placeholder="Same day" minDate={date ? fromDateKey(date) : undefined} disabled={!date} />
            </div>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="t-label">Who works that day</span>
          <RadioCards label="Who works that day" options={WHO} value={who} onChange={pickWho} />
        </div>
        <Collapse open={who === 'some'}>
          <FormField label="Departments that work" htmlFor="holiday-departments" hint="Their checklists run as on a normal day. Everyone else is off.">
            <DepartmentsPicker id="holiday-departments" title="Departments that work" selected={departmentIds} onChange={setDepartmentIds} />
          </FormField>
        </Collapse>
      </form>
    </Modal>
  );
};
