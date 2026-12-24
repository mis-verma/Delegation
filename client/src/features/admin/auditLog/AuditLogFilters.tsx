import { useMemo, type ReactNode } from 'react';
import { AppliedFilters, Combobox, DateRangePicker, type AppliedFilter, type ComboboxOption, type DateRangeValue } from '../../../components';
import { FilterPanel, FilterSection } from '../../attention/FilterPanel';
import { AUDIT_ENTITY_TYPES, AUDIT_SOURCES, type AuditLogFilter } from '../../../api/auditLogs';
import { ENTITY_TYPE_CONFIG, ACTION_CONFIG, ACTION_KEYS, SOURCE_CONFIG, actionConfig, countActiveFilters } from './auditLogDisplay';
import { endOfDay } from '../../../lib/dateRange';
import type { AdminUser } from '../../../api/admin';

const ENTITY_TYPE_OPTIONS: ComboboxOption[] = AUDIT_ENTITY_TYPES.map((value) => ({
  value,
  label: ENTITY_TYPE_CONFIG[value].label,
}));

const ACTION_OPTIONS: ComboboxOption[] = ACTION_KEYS.map((value) => ({
  value,
  label: ACTION_CONFIG[value].label,
}));

const SOURCE_OPTIONS: ComboboxOption[] = AUDIT_SOURCES.map((value) => ({
  value,
  label: value === 'APP' ? 'App' : SOURCE_CONFIG[value].label,
}));

const shortDay = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const personName = (u: { firstName: string; lastName: string | null }) =>
  u.lastName ? `${u.firstName} ${u.lastName}` : u.firstName;

interface AuditLogFiltersProps {
  filter: AuditLogFilter;
  onChange: (patch: Partial<AuditLogFilter>) => void;
  onClearAll: () => void;
  users?: AdminUser[];
  /** Read out beside the buttons, e.g. "30 of 214 changes". */
  summary: string;
  /** Sits before the filter button: the view toggle. */
  trailing?: ReactNode;
}

export const AuditLogFilters = ({ filter, onChange, onClearAll, users, summary, trailing }: AuditLogFiltersProps) => {
  const count = countActiveFilters(filter);

  const actorOptions = useMemo<ComboboxOption[]>(
    () => (users ?? []).map((u) => ({ value: u.id, label: personName(u) })),
    [users],
  );

  const dateRange: DateRangeValue = {
    from: filter.from ? new Date(filter.from) : null,
    to: filter.to ? new Date(filter.to) : null,
  };

  const onDateRangeChange = (range: DateRangeValue) =>
    onChange({
      from: range.from ? range.from.toISOString() : undefined,
      to: range.to ? endOfDay(range.to).toISOString() : undefined,
    });

  const actor = filter.actorId ? (users ?? []).find((u) => u.id === filter.actorId) : undefined;
  const from = dateRange.from;
  const to = dateRange.to;

  const applied: AppliedFilter[] = [];
  if (filter.entityType) applied.push({ key: 'entity', label: ENTITY_TYPE_CONFIG[filter.entityType as keyof typeof ENTITY_TYPE_CONFIG]?.label ?? filter.entityType, onRemove: () => onChange({ entityType: undefined }) });
  if (filter.action) applied.push({ key: 'action', label: actionConfig(filter.action).label, onRemove: () => onChange({ action: undefined }) });
  if (filter.actorId) applied.push({ key: 'actor', label: actor ? `By ${personName(actor)}` : 'By one person', onRemove: () => onChange({ actorId: undefined }) });
  if (filter.source) applied.push({ key: 'source', label: `From ${SOURCE_OPTIONS.find((o) => o.value === filter.source)?.label ?? filter.source}`, onRemove: () => onChange({ source: undefined }) });
  const whenLabel = [from && to && `${shortDay(from)} to ${shortDay(to)}`, from && `From ${shortDay(from)}`, to && `Until ${shortDay(to)}`].find(Boolean);
  if (whenLabel) applied.push({ key: 'when', label: whenLabel, onRemove: () => onChange({ from: undefined, to: undefined }) });

  return (
    <section aria-label="Filters" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span aria-live="polite" className="mr-auto text-sm tabular-nums text-text-secondary">{summary}</span>
        {trailing}
        <FilterPanel label="Filters" count={count} onReset={onClearAll}>
          <FilterSection title="What">
            <Combobox
              id="audit-what"
              label="What"
              value={filter.entityType ?? ''}
              onChange={(v) => onChange({ entityType: v || undefined })}
              options={ENTITY_TYPE_OPTIONS}
              emptyOptionLabel="Anything"
              placeholder="Search..."
            />
          </FilterSection>

          <FilterSection title="Action">
            <Combobox
              id="audit-action"
              label="Action"
              value={filter.action ?? ''}
              onChange={(v) => onChange({ action: v || undefined })}
              options={ACTION_OPTIONS}
              emptyOptionLabel="Any action"
              placeholder="Search..."
            />
          </FilterSection>

          <FilterSection title="Who">
            <Combobox
              id="audit-who"
              label="Who"
              value={filter.actorId ?? ''}
              onChange={(v) => onChange({ actorId: v || undefined })}
              options={actorOptions}
              emptyOptionLabel="Everyone"
              placeholder="Search people..."
            />
          </FilterSection>

          <FilterSection title="Source">
            <Combobox
              id="audit-source"
              label="Source"
              value={filter.source ?? ''}
              onChange={(v) => onChange({ source: v || undefined })}
              options={SOURCE_OPTIONS}
              emptyOptionLabel="Any source"
              placeholder="Search..."
            />
          </FilterSection>

          <FilterSection title="When">
            <DateRangePicker value={dateRange} onChange={onDateRangeChange} placeholder="Any time" placeholderIsValue />
          </FilterSection>
        </FilterPanel>
      </div>
      <AppliedFilters items={applied} onClearAll={onClearAll} />
    </section>
  );
};
