import { useCallback, useState, type ReactNode } from 'react';
import { AlarmClock, Building2, CalendarClock, CalendarPlus, Clock, ShieldAlert, ShieldCheck, Store, Search, User, X, ArrowUpDown } from 'lucide-react';
import { Combobox } from '../../components';
import { OptionsSheet, OptionSection, OptionSelect, OptionSegmented, ChoiceChip, ChoiceIcon, ChoiceWrap, ChoiceClear } from '../../components/optionsSheet';
import { cn } from '@/lib/utils';
import { useUrlText } from '../../lib/useUrlText';
import type { QueueLookups } from './useChecklistQueue';
import type { QueueParams, QueueParamsPatch } from './useQueueParams';
import { AGE_OPTIONS, SORT_OPTIONS, UNASSIGNED, type AgeFilter, type SortKey } from './verificationModel';

interface QueueToolbarProps {
  params: QueueParams;
  patch: (change: QueueParamsPatch, options?: { replace?: boolean }) => void;
  lookups: QueueLookups;
  attentionAvailable: boolean;
  filtersActive: boolean;
  onClear: () => void;
  shownCount?: number | null;
  /** The section pill bar, first in the row on desktop and on its own row on phones. */
  leading?: ReactNode;
  /** The bulk approve action at the end of the row. */
  trailing?: ReactNode;
}

const SORT_LABEL = Object.fromEntries(SORT_OPTIONS.map((o) => [o.value, o.label])) as Record<SortKey, string>;
const SORT_ICON: Record<SortKey, typeof Clock> = { oldest: Clock, overdue: AlarmClock, compliance: ShieldCheck, newest: CalendarPlus };

const AGE_SEGMENTS = AGE_OPTIONS.map((o) => ({
  value: o.value,
  label: o.value === 'any' ? 'Any age' : `${o.value}+ days`,
  icon: o.value === 'any' ? Clock : CalendarClock,
}));

const AppliedChip = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
  <span className="flex items-center gap-1 h-8 pl-3 pr-1 rounded-full border border-border/60 bg-surface t-meta font-display font-semibold text-text">
    <span className="truncate max-w-[12rem]">{label}</span>
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter: ${label}`}
      className="relative flex items-center justify-center size-6 shrink-0 rounded-full text-text-muted hover:text-text hover:bg-surface-hover transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5"
    >
      <X size={14} aria-hidden />
    </button>
  </span>
);

export const QueueToolbar = ({ params, patch, lookups, attentionAvailable, filtersActive, onClear, shownCount, leading, trailing }: QueueToolbarProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useUrlText(params.q, useCallback((q: string) => patch({ q }), [patch]));

  const attention = params.attention && attentionAvailable;
  const storeName = params.store ? lookups.stores.find((s) => s.id === params.store)?.name ?? 'Store' : null;
  const deptName = params.dept ? (params.dept === UNASSIGNED ? 'No department' : lookups.departments.find((d) => d.id === params.dept)?.name ?? 'Department') : null;
  const personName = params.person ? lookups.people.find((p) => p.id === params.person)?.name ?? 'Person' : null;
  const ageLabel = params.age !== 'any' ? AGE_SEGMENTS.find((a) => a.value === params.age)?.label ?? null : null;

  const activeCount = (params.store ? 1 : 0) + (params.dept ? 1 : 0) + (params.person ? 1 : 0) + (params.age !== 'any' ? 1 : 0) + (attention ? 1 : 0);
  const showLabel = shownCount == null ? 'Show results' : `Show ${shownCount} ${shownCount === 1 ? 'item' : 'items'}`;

  return (
    <div className="sticky top-0 z-20 -my-2 flex flex-col gap-3 bg-background py-2">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
        {leading}
        <div className="flex min-w-0 flex-1 items-center gap-2">
        <label
          className={cn(
            'relative flex h-10 pointer-coarse:h-12 min-w-0 flex-1 items-center rounded-xl border border-border/60 bg-surface-hover cursor-text transition-colors duration-150 ease-out',
            'hover:border-border-hover',
            'focus-within:bg-surface focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-500/30',
          )}
        >
          <span className="sr-only">Search by title, person or store</span>
          <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-text-light pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="h-full w-full min-w-0 bg-transparent pl-9 pr-9 text-base sm:text-sm font-display text-text placeholder:text-text-light outline-none [&::-webkit-search-cancel-button]:appearance-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => { setSearch(''); patch({ q: '' }); }}
              className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center size-11 sm:size-9 rounded-lg text-text-muted hover:text-text transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </label>

        <OptionsSheet
          isOpen={open}
          setIsOpen={setOpen}
          activeCount={activeCount}
          subtitle={filtersActive ? 'Showing a narrowed view' : 'Everything waiting for you'}
          onReset={() => { onClear(); patch({ sort: 'oldest', tab: 'all', open: null }); }}
          canReset={filtersActive || params.sort !== 'oldest'}
          showLabel={showLabel}
        >
          <OptionSection icon={ArrowUpDown} label="Sort by">
            <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={params.sort} onChange={(sort) => patch({ sort })} />
          </OptionSection>

          <OptionSection icon={Clock} label="How long waiting">
            <OptionSegmented
              options={AGE_SEGMENTS}
              value={params.age}
              onChange={(age: AgeFilter) => patch({ age })}
            />
          </OptionSection>

          {lookups.stores.length > 0 && (
            <OptionSection icon={Store} label="Store" aside={params.store ? <ChoiceClear onClick={() => patch({ store: null })} /> : undefined}>
              <ChoiceWrap>
                {lookups.stores.map((s) => (
                  <ChoiceChip
                    key={s.id}
                    active={params.store === s.id}
                    onClick={() => patch({ store: params.store === s.id ? null : s.id })}
                    lead={<ChoiceIcon icon={Store} tone="bg-primary-600" />}
                  >
                    {s.name}
                  </ChoiceChip>
                ))}
              </ChoiceWrap>
            </OptionSection>
          )}

          <OptionSection icon={Building2} label="Department" aside={params.dept ? <ChoiceClear onClick={() => patch({ dept: null })} /> : undefined}>
            <ChoiceWrap>
              {lookups.departments.map((d) => (
                <ChoiceChip
                  key={d.id}
                  active={params.dept === d.id}
                  onClick={() => patch({ dept: params.dept === d.id ? null : d.id })}
                  lead={<ChoiceIcon icon={Building2} tone="bg-primary-600" />}
                >
                  {d.name}
                </ChoiceChip>
              ))}
              <ChoiceChip
                active={params.dept === UNASSIGNED}
                onClick={() => patch({ dept: params.dept === UNASSIGNED ? null : UNASSIGNED })}
              >
                No department
              </ChoiceChip>
            </ChoiceWrap>
          </OptionSection>

          <OptionSection icon={User} label="Person" aside={params.person ? <ChoiceClear onClick={() => patch({ person: null })} /> : undefined}>
            <Combobox
              value={params.person ?? ''}
              onChange={(v) => patch({ person: v || null })}
              options={lookups.people.map((p) => ({ value: p.id, label: p.name }))}
              emptyOptionLabel="All people"
              placeholder="Search people..."
            />
          </OptionSection>

          <OptionSection icon={ShieldAlert} label="Checklists">
            <ChoiceWrap>
              <ChoiceChip
                active={attention}
                onClick={() => attentionAvailable && patch({ attention: !params.attention })}
                lead={<ChoiceIcon icon={ShieldAlert} tone="bg-warning" />}
              >
                Needs attention only
              </ChoiceChip>
            </ChoiceWrap>
            {!attentionAvailable && (
              <p className="t-meta font-display text-text-muted">Only applies to checklists. Switch the Type to All or Checklists to use it.</p>
            )}
          </OptionSection>
        </OptionsSheet>
        {trailing}
        </div>
      </div>

      {filtersActive && (
        <div className="flex flex-wrap items-center gap-2">
          {storeName && <AppliedChip label={storeName} onRemove={() => patch({ store: null })} />}
          {deptName && <AppliedChip label={deptName} onRemove={() => patch({ dept: null })} />}
          {personName && <AppliedChip label={personName} onRemove={() => patch({ person: null })} />}
          {ageLabel && <AppliedChip label={ageLabel} onRemove={() => patch({ age: 'any' })} />}
          {attention && <AppliedChip label="Needs attention" onRemove={() => patch({ attention: false })} />}
          {params.q.trim() && <AppliedChip label={`Search: ${params.q.trim()}`} onRemove={() => patch({ q: '' })} />}
          <button
            type="button"
            onClick={onClear}
            className="h-8 px-2.5 pointer-coarse:h-11 pointer-coarse:px-3 rounded-lg t-meta font-display font-medium text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
};
