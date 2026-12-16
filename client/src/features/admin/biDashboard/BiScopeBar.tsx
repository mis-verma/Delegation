import { X } from 'lucide-react';
import { Button, DateRangePicker, type DateRangeValue } from '../../../components';
import { SelectDropdown } from '../../../components/dropdown';
import { BI_SELECT_TRIGGER } from '../biSelectStyle';

interface Option { value: string; label: string }

interface BiScopeBarProps {
  stores: Option[];
  departments: Option[];
  storeId: string;
  departmentId: string;
  range: DateRangeValue;
  onFilter: (patch: { store?: string; dept?: string }) => void;
  onClear: () => void;
  onRange: (range: DateRangeValue) => void;
}

/** Store, department and dates in one bar: two selects side by side on a phone, one row from sm up. */
export const BiScopeBar = ({ stores, departments, storeId, departmentId, range, onFilter, onClear, onRange }: BiScopeBarProps) => {
  const filtered = !!storeId || !!departmentId;
  const clear = (className: string) => filtered && (
    <Button type="button" variant="ghost" size="sm" onClick={onClear} className={`shrink-0 gap-1.5 ${className}`}>
      <X className="size-4" aria-hidden />
      Clear
    </Button>
  );
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between" role="group" aria-label="Filters">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <SelectDropdown
          aria-label="Store"
          triggerClassName={BI_SELECT_TRIGGER}
          value={storeId}
          onChange={(v) => onFilter({ store: v })}
          options={[{ value: '', label: 'All stores' }, ...stores]}
        />
        <SelectDropdown
          aria-label="Department"
          triggerClassName={BI_SELECT_TRIGGER}
          value={departmentId}
          onChange={(v) => onFilter({ dept: v })}
          options={[{ value: '', label: 'All departments' }, ...departments]}
        />
        {clear('hidden sm:inline-flex')}
      </div>
      <div className="flex items-center gap-2">
        <DateRangePicker value={range} onChange={onRange} placeholder="Pick dates" className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
        {clear('h-11 sm:hidden')}
      </div>
    </div>
  );
};
