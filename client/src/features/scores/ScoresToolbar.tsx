import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DateRangePicker, type DateRangeValue } from '../../components';
import { SelectDropdown } from '../../components/dropdown';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import type { ExplorerModule, ExplorerRecurrence, ExplorerView } from '../../api/scores';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { windowFor } from '../dashboard/scorePeriods';
import { FilterChips, FilterPanel, FilterSection, type FilterChipItem } from '../attention/FilterPanel';
import { useCloseFilterPanel } from '../attention/filterPanelContext';
import { periodOf, RECURRENCE_OPTIONS, scopeOf, stepWindow, VIEW_LABEL, type WindowScope } from './scoresDisplay';

interface Option { value: string; label: string }
type ModuleChoice = 'all' | ExplorerModule;
type ShowAs = 'list' | 'matrix';

const SCOPES: readonly WindowScope[] = ['week', 'month', 'quarter', 'year', 'custom'];
const SCOPE_LABEL: Record<WindowScope, string> = { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year', custom: 'Custom' };
const MODULES: readonly ModuleChoice[] = ['all', 'checklist', 'ticket', 'delegation'];
const MODULE_LABEL: Record<ModuleChoice, string> = { all: 'All', checklist: 'Checklists', ticket: 'Tickets', delegation: 'Delegations' };
const SHOW_AS: readonly ShowAs[] = ['list', 'matrix'];
const SHOW_AS_LABEL: Record<ShowAs, string> = { list: 'List', matrix: 'Fill matrix' };

// A segmented choice inside the panel that closes it on a pick, so a choice is two taps, not three.
const ClosingTabs = <T extends string>({ value, options, labels, onChange }: { value: T; options: readonly T[]; labels: Record<T, string>; onChange: (next: T) => void }) => {
  const close = useCloseFilterPanel();
  return <PeriodTabControl value={value} options={options} labels={labels} onChange={(next) => { onChange(next); close(); }} className="w-full" fill />;
};

interface ScoresToolbarProps {
  from: string;
  to: string;
  today: string;
  /** The window in words, for custom dates that are not a week, month, quarter or year. */
  label: string;
  range: DateRangeValue;
  onWindow: (from: string, to: string) => void;
  onRange: (range: DateRangeValue) => void;
  view: ExplorerView;
  views: readonly ExplorerView[];
  onView: (view: ExplorerView) => void;
  canMatrix: boolean;
  matrix: boolean;
  onMatrix: (on: boolean) => void;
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
  from, to, today, label, range, onWindow, onRange, view, views, onView, canMatrix, matrix, onMatrix, stores, departments,
  storeId, departmentId, module, recurrence, onChange, onClear, note, updatedAt, isRefreshing, onRefresh, actions,
}: ScoresToolbarProps) => {
  const [pickingCustom, setPickingCustom] = useState(false);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [draft, setDraft] = useState<{ base: DateRangeValue; value: DateRangeValue } | null>(null);
  const shownRange = draft && draft.base === range ? draft.value : range;

  const scope = scopeOf(from, to, today);
  const known = periodOf(from, to, today);
  const buttonLabel = known ? windowFor(known.period, known.offset, today).label : label;
  const showRecurrence = !module || module === 'checklist';
  const count = [storeId, departmentId, module, recurrence !== 'all' ? recurrence : ''].filter(Boolean).length;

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

  const storeName = stores?.find((o) => o.value === storeId)?.label;
  const departmentName = departments?.find((o) => o.value === departmentId)?.label;
  const chips = useMemo<FilterChipItem[]>(() => [
    ...(module ? [{ key: 'module', label: MODULE_LABEL[module], onClear: () => onChange({ module: '' }) }] : []),
    ...(storeId ? [{ key: 'store', label: storeName ?? 'Store', onClear: () => onChange({ store: '' }) }] : []),
    ...(departmentId ? [{ key: 'department', label: departmentName ?? 'Department', onClear: () => onChange({ dept: '' }) }] : []),
    ...(showRecurrence && recurrence !== 'all' ? [{ key: 'kind', label: RECURRENCE_OPTIONS.find((o) => o.value === recurrence)?.label ?? 'Kind', onClear: () => onChange({ rec: 'all' }) }] : []),
  ], [module, storeId, storeName, departmentId, departmentName, recurrence, showRecurrence, onChange]);

  const stepLabel = scope === 'custom' ? 'dates' : scope;
  // The same period controls sit in the filter panel and, on phones, behind the date button.
  const periodControls = (onPicked?: () => void) => (
    <>
      <PeriodTabControl value={pickingCustom ? 'custom' : scope} options={SCOPES} labels={SCOPE_LABEL} onChange={(next) => { chooseScope(next); if (next !== 'custom') onPicked?.(); }} className="w-full" fill />
      {(pickingCustom || scope === 'custom') && (
        <DateRangePicker value={shownRange} onChange={changeRange} placeholder="Pick dates" placeholderIsValue className="w-full" triggerClassName="min-h-11 w-full" />
      )}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <button type="button" onClick={() => step(-1)} className={ICON_BUTTON} aria-label={`Previous ${stepLabel}`}><ChevronLeft className="size-4" aria-hidden="true" /></button>
        <span className="t-meta font-display font-semibold text-text">{buttonLabel}</span>
        <button type="button" onClick={() => step(1)} disabled={to >= today} className={cn(ICON_BUTTON, 'disabled:cursor-not-allowed disabled:opacity-40')} aria-label={`Next ${stepLabel}`}><ChevronRight className="size-4" aria-hidden="true" /></button>
      </div>
    </>
  );
  const updated = updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : 'Refresh the scores';

  return (
    <section aria-label="Filters" className="flex flex-wrap items-center gap-2 max-sm:order-first">
      <Popover open={periodOpen} onOpenChange={setPeriodOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Period: ${buttonLabel}`}
            className="inline-flex h-11 min-w-0 shrink cursor-pointer items-center justify-between gap-2 rounded-xl border border-border/60 bg-surface px-3.5 t-card font-display font-semibold text-text outline-none transition-colors duration-200 ease-out hover:border-border-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 data-[state=open]:border-primary-500/50 sm:hidden"
          >
            <span className="truncate">{buttonLabel}</span>
            <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-3 p-3">
          {periodControls(() => setPeriodOpen(false))}
        </PopoverContent>
      </Popover>
      {/* Phone only: pushes the filter button to the row's right edge, since the period button above is phone-only too. */}
      <span className="flex-1 sm:hidden" aria-hidden />
      <FilterPanel
        label={buttonLabel}
        count={count}
        onReset={onClear}
        step={{
          onPrev: () => step(-1),
          onNext: () => step(1),
          nextDisabled: to >= today,
          prevLabel: `Previous ${stepLabel}`,
          nextLabel: `Next ${stepLabel}`,
        }}
      >
        <FilterSection title="View as">
          <SelectDropdown label="View as" aria-label="View as" value={view} onChange={onView} options={views.map((v) => ({ value: v, label: VIEW_LABEL[v] }))} />
          {canMatrix && <ClosingTabs value={matrix ? 'matrix' : 'list'} options={SHOW_AS} labels={SHOW_AS_LABEL} onChange={(next) => onMatrix(next === 'matrix')} />}
        </FilterSection>
        <FilterSection title="Module">
          <ClosingTabs value={module ?? 'all'} options={MODULES} labels={MODULE_LABEL} onChange={(next) => onChange({ module: next === 'all' ? '' : next })} />
        </FilterSection>
        <FilterSection title="Period">
          {periodControls()}
        </FilterSection>
        {(stores || departments) && (
          <FilterSection title="Where">
            {stores && <SelectDropdown label="Store" aria-label="Store" value={storeId} onChange={(v) => onChange({ store: v })} options={[{ value: '', label: 'All stores' }, ...stores]} />}
            {departments && <SelectDropdown label="Department" aria-label="Department" value={departmentId} onChange={(v) => onChange({ dept: v })} options={[{ value: '', label: 'All departments' }, ...departments]} />}
            {note && <p className="t-meta text-text-muted">{note}</p>}
          </FilterSection>
        )}
        {!stores && !departments && note && <p className="t-meta text-text-muted">{note}</p>}
        {showRecurrence && (
          <FilterSection title="Checklist kind">
            <SelectDropdown label="Checklist kind" aria-label="Checklist kind" value={recurrence} onChange={(v) => onChange({ rec: v })} options={RECURRENCE_OPTIONS.map((o) => ({ value: o.value as ExplorerRecurrence, label: o.label }))} />
          </FilterSection>
        )}
      </FilterPanel>
      {chips.length > 0 && <div className="max-sm:order-last max-sm:w-full"><FilterChips chips={chips} /></div>}
      {/* sm and up only: pushes refresh and actions to the row's right edge, past the filter button and chips. */}
      <span className="hidden sm:block sm:flex-1" aria-hidden />
      <button type="button" onClick={onRefresh} aria-label={updated} title={updated} className={ICON_BUTTON}>
        <RefreshCw className={cn('size-4', isRefreshing && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
      </button>
      {actions}
    </section>
  );
};
