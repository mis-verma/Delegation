import { useState } from 'react';
import { Combobox, Switch, type ComboboxOption } from '../../../../components';
import { ChoiceChip, ChoiceClear, ChoiceWrap, OptionSection, OptionsSheet } from '../../../../components/optionsSheet';
import { plural } from '../../checklistDisplay';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../../recurrenceRegistry';
import { PERIOD_OPTIONS, SORT_OPTIONS, type FilterKey, type ListFilters } from './listOptions';

interface ChecklistFilterSheetProps {
  filters: ListFilters;
  onChange: <K extends FilterKey>(key: K, value: ListFilters[K]) => void;
  onReset: () => void;
  activeCount: number;
  total: number;
  stores: ComboboxOption[];
  departments: ComboboxOption[];
  people: ComboboxOption[];
}

const FREQUENCIES = [{ value: 'all', label: 'Any' }, ...RECURRENCE_ORDER.map((value) => ({ value, label: RECURRENCE_LABEL[value] }))] as const;

export const ChecklistFilterSheet = ({ filters, onChange, onReset, activeCount, total, stores, departments, people }: ChecklistFilterSheetProps) => {
  const [open, setOpen] = useState(false);
  const pickers = [
    { key: 'store', label: 'Store', all: 'All stores', find: 'Find a store', options: stores },
    { key: 'department', label: 'Department', all: 'All departments', find: 'Find a department', options: departments },
    { key: 'user', label: 'Person', all: 'Anyone', find: 'Find a person', options: people },
  ] as const;

  return (
    <OptionsSheet
      isOpen={open}
      setIsOpen={setOpen}
      activeCount={activeCount}
      subtitle={plural(total, 'checklist')}
      onReset={onReset}
      canReset={activeCount > 0 || filters.sort !== 'name'}
      triggerLabel="Filters"
      iconOnly="phone"
      title="Filter and sort"
      showLabel={`Show ${plural(total, 'checklist')}`}
    >
      <OptionSection label="How often" aside={filters.recurrence !== 'all' && <ChoiceClear onClick={() => onChange('recurrence', 'all')} />}>
        <ChoiceWrap>
          {FREQUENCIES.map((o) => (
            <ChoiceChip key={o.value} active={filters.recurrence === o.value} onClick={() => onChange('recurrence', o.value)}>{o.label}</ChoiceChip>
          ))}
        </ChoiceWrap>
      </OptionSection>

      <div className="grid gap-4 sm:grid-cols-[1fr_1.3fr_1fr] sm:gap-3">
        {pickers.map((p) => (
          <div key={p.key} className="flex min-w-0 flex-col gap-1.5">
            <span className="t-label">{p.label}</span>
            <Combobox
              label={p.label}
              value={filters[p.key]}
              onChange={(value) => onChange(p.key, value)}
              options={p.options}
              emptyOptionLabel={p.all}
              placeholder={p.all}
              searchPlaceholder={p.find}
            />
          </div>
        ))}
      </div>

      <OptionSection label="Made" aside={filters.period !== 'all' && <ChoiceClear onClick={() => onChange('period', 'all')} />}>
        <ChoiceWrap>
          {PERIOD_OPTIONS.map((o) => (
            <ChoiceChip key={o.value} active={filters.period === o.value} onClick={() => onChange('period', o.value)}>{o.label}</ChoiceChip>
          ))}
        </ChoiceWrap>
      </OptionSection>

      <OptionSection label="Sort by">
        <ChoiceWrap>
          {SORT_OPTIONS.map((o) => (
            <ChoiceChip key={o.value} active={filters.sort === o.value} onClick={() => onChange('sort', o.value)}>{o.label}</ChoiceChip>
          ))}
        </ChoiceWrap>
      </OptionSection>

      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        <span className="t-label">Group by store</span>
        <Switch checked={filters.group} onChange={(next) => onChange('group', next)} aria-label="Group by store" />
      </label>
    </OptionsSheet>
  );
};
