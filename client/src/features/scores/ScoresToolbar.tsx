import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Combobox, DateRangePicker, type AppliedFilter, type DateRangeValue } from '../../components';
import { SelectDropdown } from '../../components/dropdown';
import { FilterPanel, FilterSection } from '../attention/FilterPanel';
import type { ExplorerModule, ExplorerRecurrence } from '../../api/scores';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { windowFor } from '../dashboard/scorePeriods';
import { periodOf, RECURRENCE_OPTIONS, scopeOf, stepWindow, type WindowScope } from './scoresDisplay';

interface Option { value: string; label: string }
type ModuleChoice = 'all' | ExplorerModule;

const SCOPES: readonly WindowScope[] = ['week', 'month', 'quarter', 'year', 'custom'];
const SCOPE_LABEL: Record<WindowScope, string> = { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year', custom: 'Custom' };
const SCOPE_SHORT: Partial<Record<WindowScope, string>> = { quarter: 'Qtr', custom: 'Range' };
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

const ICON_BUTTON = 'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border/60 bg-surface text-text-muted outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40';

export const ScoresToolbar = ({
  from, to, today, label, range, onWindow, onRange, stores, departments,
  storeId, departmentId, module, recurrence, onChange, onClear, note, updatedAt, isRefreshing, onRefresh, actions,
}: ScoresToolbarProps) => {
  const [pickingCustom, setPickingCustom] = useState(false);
  const [draft, setDraft] = useState<{ base: DateRangeValue; value: DateRangeValue } | null>(null);
  const shownRange = draft && draft.base === range ? draft.value : range;

  const scope = scopeOf(from, to, today);
  const known = periodOf(from, to, today);
  // This year goes without saying: "13 Dec to 19 Dec", not "13 Dec 2026 to 19 Dec 2026".
  const windowLabel = (known ? windowFor(known.period, known.offset, today).label : label).replaceAll(` ${today.slice(0, 4)}`, '');
  const custom = pickingCustom || scope === 'custom';
  const showRecurrence = !module || module === 'checklist';

  const step = (direction: -1 | 1) => {
    const next = stepWindow(from, to, direction, today);
    onWindow(next.from, next.to);
  };
  const chooseScope = (next: WindowScope) => {
    if (next === 'custom') {
      setPickingCustom(true);
      return;
    }
    setPickingCustom(false);
    const w = windowFor(next, 0, today);
    onWindow(w.from, w.to);
  };
  const changeRange = (next: DateRangeValue) => {
    if (next.from && next.to) {
      setDraft(null);
      onRange(next);
    } else {
      setDraft({ base: range, value: next });
    }
  };

  const stepLabel = scope === 'custom' ? 'dates' : scope;
  const updated = updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}` : 'Refresh the scores';
  const nameOf = (options: Option[] | undefined, id: string) => options?.find((o) => o.value === id)?.label;
  const applied: AppliedFilter[] = [];
  if (module) applied.push({ key: 'module', label: MODULE_LABEL[module], onRemove: () => onChange({ module: '' }) });
  if (storeId) applied.push({ key: 'store', label: nameOf(stores, storeId) ?? 'One store', onRemove: () => onChange({ store: '' }) });
  if (departmentId) applied.push({ key: 'dept', label: nameOf(departments, departmentId) ?? 'One department', onRemove: () => onChange({ dept: '' }) });
  if (recurrence !== 'all') applied.push({ key: 'kind', label: `${RECURRENCE_OPTIONS.find((o) => o.value === recurrence)?.label ?? 'One kind of'} checklists`, onRemove: () => onChange({ rec: 'all' }) });

  return (
    <section aria-label="Filters" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <PeriodTabControl value={pickingCustom ? 'custom' : scope} options={SCOPES} labels={SCOPE_LABEL} shortLabels={SCOPE_SHORT} onChange={chooseScope} fill="phone" className="w-full sm:w-auto max-sm:[&_button]:px-1.5" />
        {/* Own dates show once, in the picker; a set period steps with arrows around its name. */}
        {custom ? (
          <DateRangePicker value={shownRange} onChange={changeRange} placeholder="Pick dates" placeholderIsValue className="min-w-0 flex-1 sm:w-64 sm:flex-none" triggerClassName="min-h-11 w-full" />
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
            <button type="button" onClick={() => step(-1)} className={ICON_BUTTON} aria-label={`Previous ${stepLabel}`}><ChevronLeft className="size-4" aria-hidden="true" /></button>
            <span className="min-w-0 flex-1 text-center t-meta font-display font-semibold leading-snug text-text line-clamp-2 sm:flex-none">{windowLabel}</span>
            <button type="button" onClick={() => step(1)} disabled={to >= today} className={cn(ICON_BUTTON, 'disabled:invisible')} aria-label={`Next ${stepLabel}`}><ChevronRight className="size-4" aria-hidden="true" /></button>
          </div>
        )}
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
          <button type="button" onClick={onRefresh} aria-label={updated} title={updated} className={ICON_BUTTON}>
            <RefreshCw className={cn('size-4', isRefreshing && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
          </button>
          {actions}
        </div>
      </div>
      <AppliedFilters items={applied} onClearAll={onClear} />
      {note && <p className="t-meta text-text-muted">{note}</p>}
    </section>
  );
};
