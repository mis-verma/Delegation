import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../../components/button';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { OptionList } from '../../components/dropdown/OptionList';
import { useDepartmentsQuery, useStoresQuery } from '../tickets/hook';
import { departmentPickNames, departmentPickRows, toggleDepartmentPick } from './departmentPicks';

interface DepartmentsPickerProps {
  id?: string;
  /** Names the list on a phone. */
  title: string;
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}

/** Picks whole departments, one store's or the same one in every store. */
export const DepartmentsPicker = ({ id, title, selected, onChange }: DepartmentsPickerProps) => {
  const [open, setOpen] = useState(false);
  const { data: departments = [], isPending } = useDepartmentsQuery();
  const { data: stores = [] } = useStoresQuery();
  const rows = useMemo(() => departmentPickRows(departments, stores, selected), [departments, stores, selected]);
  const names = useMemo(() => departmentPickNames(selected, departments), [departments, selected]);

  return (
    <PickerShell
      bare
      list
      open={open}
      onOpenChange={setOpen}
      title={title}
      trigger={(
        <button type="button" id={id} className="group field-box flex cursor-pointer items-center gap-2 text-left">
          <span className={cn('line-clamp-2 min-w-0 flex-1 leading-snug', !names.length && 'font-normal text-text-light')}>{names.join(', ') || 'Pick departments'}</span>
          <ChevronDown className="size-4 shrink-0 text-text-muted transition-transform duration-150 group-aria-expanded:rotate-180" aria-hidden />
        </button>
      )}
      sheetFooter={<Button variant="primary" onClick={() => setOpen(false)} className="h-11 w-full font-display">Done</Button>}
    >
      <OptionList
        multiple
        searchable
        searchPlaceholder="Search departments"
        emptyText="No departments yet"
        isLoading={isPending}
        options={rows.options}
        selected={rows.selected}
        onToggle={(value) => onChange(toggleDepartmentPick(selected, value, departments))}
      />
    </PickerShell>
  );
};
