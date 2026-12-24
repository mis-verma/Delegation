import { useMemo, type ReactNode } from 'react';
import { DateRangePicker, type DateRangeValue } from '../../../components';
import { AppliedFilters, type AppliedFilter } from '../../../components/appliedFilters';
import { Combobox, type ComboboxOption } from '../../../components/combobox';
import { SelectDropdown } from '../../../components/dropdown';
import { Segmented } from '../../../components/segmented';
import { MODULE_LABEL } from '../../../lib/scoreLabels';
import { BI_SELECT_TRIGGER } from '../biSelectStyle';
import { MODULES, type BiModule, type Option } from './biDashboardData';

const MODULE_OPTIONS: { value: BiModule; label: string; shortLabel?: string }[] = [
  { value: 'all', label: 'All work', shortLabel: 'All' },
  ...MODULES.map((m) => ({ value: m, label: MODULE_LABEL[m] })),
];

/** The URL key each filter lives under. */
export type BiFilterKey = 'store' | 'dept' | 'person' | 'module';

interface BiScopeBarProps {
  /** Heads are pinned to their own department, so the store and department pickers are not theirs to use. */
  pinned: boolean;
  stores: Option[];
  departments: Option[];
  people: ComboboxOption[];
  peopleLoading: boolean;
  storeId: string;
  departmentId: string;
  personId: string;
  module: BiModule;
  range: DateRangeValue;
  onFilter: (patch: Partial<Record<BiFilterKey, string | null>>) => void;
  onClear: () => void;
  onRange: (range: DateRangeValue) => void;
  /** Sits at the end of the bar, after the dates. */
  actions?: ReactNode;
}

const labelOf = (options: readonly Option[], id: string) => options.find((o) => o.value === id)?.label ?? 'Picked';

/** Store, department, person, module and dates in one bar, with the active filters as chips you can clear one by one. */
export const BiScopeBar = ({ pinned, stores, departments, people, peopleLoading, storeId, departmentId, personId, module, range, onFilter, onClear, onRange, actions }: BiScopeBarProps) => {
  const applied = useMemo<AppliedFilter[]>(
    () => [
      ...(storeId ? [{ key: 'store', label: `Store: ${labelOf(stores, storeId)}`, onRemove: () => onFilter({ store: null, person: null }) }] : []),
      ...(departmentId ? [{ key: 'dept', label: `Department: ${labelOf(departments, departmentId)}`, onRemove: () => onFilter({ dept: null, person: null }) }] : []),
      ...(personId ? [{ key: 'person', label: `Person: ${labelOf(people, personId)}`, onRemove: () => onFilter({ person: null }) }] : []),
      ...(module !== 'all' ? [{ key: 'module', label: `Only ${MODULE_LABEL[module].toLowerCase()}`, onRemove: () => onFilter({ module: null }) }] : []),
    ],
    [storeId, departmentId, personId, module, stores, departments, people, onFilter],
  );

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3 sm:p-4" role="group" aria-label="Filters">
      <div className="flex flex-col gap-2 @min-[58rem]:flex-row @min-[58rem]:items-center @min-[58rem]:justify-between">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {!pinned && (
            <>
              <SelectDropdown
                aria-label="Store"
                triggerClassName={BI_SELECT_TRIGGER}
                value={storeId}
                onChange={(v) => onFilter({ store: v, dept: null, person: null })}
                options={[{ value: '', label: 'All stores' }, ...stores]}
              />
              <SelectDropdown
                aria-label="Department"
                triggerClassName={BI_SELECT_TRIGGER}
                value={departmentId}
                onChange={(v) => onFilter({ dept: v, person: null })}
                options={[{ value: '', label: 'All departments' }, ...departments]}
              />
            </>
          )}
          <div className="col-span-2 sm:w-56">
            <label htmlFor="bi-person" className="sr-only">Person</label>
            <Combobox
              id="bi-person"
              label="Person"
              value={personId}
              onChange={(v) => onFilter({ person: v })}
              options={people}
              isLoading={peopleLoading}
              emptyOptionLabel="Everyone"
              placeholder="Everyone"
              searchPlaceholder="Search people"
              // One line, so a long name never makes this field taller than the ones beside it.
              className="font-display [&>span]:line-clamp-1"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <DateRangePicker value={range} onChange={onRange} placeholder="Pick dates" className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
          {actions}
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <Segmented label="Module" options={MODULE_OPTIONS} value={module} onChange={(v) => onFilter({ module: v === 'all' ? null : v })} />
        <AppliedFilters items={applied} onClearAll={onClear} />
      </div>
    </div>
  );
};
