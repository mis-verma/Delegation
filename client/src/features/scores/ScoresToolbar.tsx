import type { ReactNode } from 'react';
import { AppliedFilters, Combobox, type AppliedFilter, type DateRangeValue } from '../../components';
import { SelectDropdown } from '../../components/dropdown';
import { FilterPanel, FilterSection } from '../attention/FilterPanel';
import type { ExplorerModule, ExplorerRecurrence } from '../../api/scores';
import { PeriodStepper } from './PeriodStepper';
import { RefreshButton } from './RefreshButton';
import { RECURRENCE_OPTIONS } from './scoresDisplay';

interface Option { value: string; label: string }
type ModuleChoice = 'all' | ExplorerModule;

const MODULES: readonly ModuleChoice[] = ['all', 'checklist', 'ticket', 'delegation'];
const MODULE_LABEL: Record<ModuleChoice, string> = { all: 'Everything', checklist: 'Checklists', ticket: 'Tickets', delegation: 'Delegations' };

interface ScoresToolbarProps {
  from: string;
  to: string;
  today: string;
  /** The window in words, for custom dates that are not a week, month, quarter or year. */
  label: string;
  range: DateRangeValue;
  onWindow: (from: string, to: string) => void;
  onRange: (range: DateRangeValue) => void;
  stores?: Option[];
  departments?: Option[];
  storeId: string;
  departmentId: string;
  module: ExplorerModule | undefined;
  recurrence: ExplorerRecurrence;
  onChange: (next: { store?: string; dept?: string; module?: ExplorerModule | ''; rec?: ExplorerRecurrence }) => void;
  onClear: () => void;
  note?: string;
  updatedAt: number | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  actions?: ReactNode;
}

export const ScoresToolbar = ({
  from, to, today, label, range, onWindow, onRange, stores, departments,
  storeId, departmentId, module, recurrence, onChange, onClear, note, updatedAt, isRefreshing, onRefresh, actions,
}: ScoresToolbarProps) => {
  const showRecurrence = !module || module === 'checklist';

  const nameOf = (options: Option[] | undefined, id: string) => options?.find((o) => o.value === id)?.label;
  const applied: AppliedFilter[] = [];
  if (module) applied.push({ key: 'module', label: MODULE_LABEL[module], onRemove: () => onChange({ module: '' }) });
  if (storeId) applied.push({ key: 'store', label: nameOf(stores, storeId) ?? 'One store', onRemove: () => onChange({ store: '' }) });
  if (departmentId) applied.push({ key: 'dept', label: nameOf(departments, departmentId) ?? 'One department', onRemove: () => onChange({ dept: '' }) });
  if (recurrence !== 'all') applied.push({ key: 'kind', label: `${RECURRENCE_OPTIONS.find((o) => o.value === recurrence)?.label ?? 'One kind of'} checklists`, onRemove: () => onChange({ rec: 'all' }) });

  return (
    <section aria-label="Filters" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <PeriodStepper from={from} to={to} today={today} label={label} range={range} onWindow={onWindow} onRange={onRange} />
        <div className="flex shrink-0 items-center gap-2 sm:ml-auto">
          <FilterPanel label="Filters" count={applied.length} onReset={onClear}>
            <FilterSection title="Kind of work">
              <SelectDropdown aria-label="Kind of work" value={module ?? 'all'} onChange={(v) => onChange({ module: v === 'all' ? '' : v })} options={MODULES.map((m) => ({ value: m, label: MODULE_LABEL[m] }))} />
            </FilterSection>
            {stores && (
              <FilterSection title="Store">
                <Combobox id="scores-store" label="Store" value={storeId} onChange={(v) => onChange({ store: v })} options={stores} emptyOptionLabel="All stores" placeholder="All stores" />
              </FilterSection>
            )}
            {departments && (
              <FilterSection title="Department">
                <Combobox id="scores-department" label="Department" value={departmentId} onChange={(v) => onChange({ dept: v })} options={departments} emptyOptionLabel="All departments" placeholder="All departments" />
              </FilterSection>
            )}
            {showRecurrence && (
              <FilterSection title="How often the checklist repeats">
                <SelectDropdown aria-label="How often the checklist repeats" value={recurrence} onChange={(v) => onChange({ rec: v })} options={RECURRENCE_OPTIONS} />
              </FilterSection>
            )}
          </FilterPanel>
          <RefreshButton updatedAt={updatedAt} isRefreshing={isRefreshing} onRefresh={onRefresh} />
          {actions}
        </div>
      </div>
      <AppliedFilters items={applied} onClearAll={onClear} />
      {note && <p className="t-meta text-text-muted">{note}</p>}
    </section>
  );
};
