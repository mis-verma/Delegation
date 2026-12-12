import { Fragment, useMemo, useState, type KeyboardEvent } from 'react';
import { ChevronRight, ClipboardCheck, ClipboardList, Eye, Layers, Search, SlidersHorizontal, Store as StoreIcon, UsersRound, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Button, CountBadge, EmptyState, InlineError, Segmented, ToggleChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TD_CLASS, TR_CLASS, NUM_CLASS, TableSkeleton, activateOnKey } from '../../../components/dataTable';
import { PickerShell } from '../../../components/dateTime/PickerShell';
import type { SubmissionChecklistOption } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { FrequencyBadge, ReportBadge } from './ReportBadge';
import { groupByFrequency, matchChecklists, summarizePeople, type ChecklistMatch, type PersonRole, type PersonSummary } from './checklistSearch';
import { formatDay, shortSubmissionId } from './submissionFormat';

export type FinderState = 'all' | 'live' | 'paused';
export type FinderRole = 'any' | 'fills' | 'reviews';

interface ChecklistFinderProps {
  checklists: SubmissionChecklistOption[] | undefined;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  search: string;
  onSearch: (value: string) => void;
  frequency: ChecklistRecurrence | null;
  onFrequency: (value: ChecklistRecurrence | null) => void;
  state: FinderState;
  onState: (value: FinderState) => void;
  role: FinderRole;
  onRole: (value: FinderRole) => void;
  onOpen: (id: string | null) => void;
}

const STATE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'paused', label: 'Paused' },
] as const;

const ROLE_OPTIONS = [
  { value: 'any', label: 'Any role' },
  { value: 'fills', label: 'Fills' },
  { value: 'reviews', label: 'Reviews' },
] as const;

const ROLE_TO_PERSON: Record<FinderRole, PersonRole | null> = { any: null, fills: 'assignee', reviews: 'reviewer' };

const CELL = cn(TD_CLASS, 'py-2.5 pointer-coarse:py-3');
const MAX_NAMES = 2;
/** More than this many people matching means the search is a fragment, not a person. */
const MAX_PEOPLE_CARDS = 3;
const FIELD_LABEL = 't-meta font-display font-semibold text-text-secondary';

const frequencyLabel = (r: ChecklistRecurrence) => RECURRENCE_LABEL[r] ?? r;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
const fillers = (c: SubmissionChecklistOption) => c.people.filter((p) => p.role === 'assignee');

/** Typing changes nothing until Search (or Enter); the parent keys this by the applied search so it resets with it. */
const SearchBar = ({ value, onSubmit }: { value: string; onSubmit: (value: string) => void }) => {
  const [draft, setDraft] = useState(value);
  const clear = () => {
    setDraft('');
    onSubmit('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Escape' || !draft) return;
    e.preventDefault();
    clear();
  };
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(draft.trim());
      }}
      className="flex min-w-0 flex-1 items-stretch sm:max-w-xl"
    >
      <label className="relative flex min-w-0 flex-1">
        <span className="sr-only">Search a person, checklist or ID</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
        <input
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search a person, checklist or ID"
          enterKeyHint="search"
          autoComplete="off"
          className="h-11 w-full min-w-0 rounded-l-xl border border-r-0 border-border bg-surface pr-11 pl-10 text-sm font-medium text-text outline-none transition-colors duration-200 ease-out placeholder:text-text-light hover:border-border-hover focus:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500/25 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {draft && (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </label>
      <Button type="submit" variant="primary" className="h-11 gap-1.5 rounded-l-none rounded-r-xl px-4 font-display">
        <Search className="size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">Search</span>
      </Button>
    </form>
  );
};

const FiltersButton = ({ state, onState, role, onRole, hasSearch }: Pick<ChecklistFinderProps, 'state' | 'onState' | 'role' | 'onRole'> & { hasSearch: boolean }) => {
  const [open, setOpen] = useState(false);
  const active = (state !== 'all' ? 1 : 0) + (role !== 'any' ? 1 : 0);
  return (
    <PickerShell
      bare
      open={open}
      onOpenChange={setOpen}
      title="Filters"
      popoverClassName="w-[min(22rem,calc(100vw-2rem))]"
      trigger={(
        <Button variant="outline" aria-label={active ? `Filters, ${active} on` : 'Filters'} className="h-11 shrink-0 gap-1.5 rounded-xl px-3.5 font-display">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span>Filters</span>
          <CountBadge count={active} label={`${active} on`} />
        </Button>
      )}
    >
      <div className="flex flex-col gap-4 p-3">
        <div className="flex flex-col gap-2">
          <span className={FIELD_LABEL}>Checklist state</span>
          <Segmented label="Checklist state" options={STATE_OPTIONS} value={state} onChange={onState} className="self-start" />
        </div>
        <div className="flex flex-col gap-2">
          <span className={FIELD_LABEL}>Person's role</span>
          <Segmented label="Person's role" options={ROLE_OPTIONS} value={role} onChange={onRole} className="self-start" />
          <span className="t-meta text-text-muted">{hasSearch ? 'Keeps only checklists the person you searched fills, or reviews.' : 'Works once you search a person.'}</span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
          <Button variant="ghost" onClick={() => { onState('all'); onRole('any'); }} disabled={!active} className="h-10 font-display pointer-coarse:h-11">Reset</Button>
          <Button variant="primary" onClick={() => setOpen(false)} className="h-10 px-5 font-display pointer-coarse:h-11">Done</Button>
        </div>
      </div>
    </PickerShell>
  );
};

/** Under the title: who the search found and in what role, otherwise who fills it. */
const PeopleLine = ({ match }: { match: ChecklistMatch }) => {
  if (match.people.length) {
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        {match.people.slice(0, MAX_NAMES).map((p) => (
          <ReportBadge
            key={p.name}
            tone={p.role === 'assignee' ? 'good' : 'info'}
            icon={p.role === 'assignee' ? ClipboardCheck : Eye}
            label={`${p.role === 'assignee' ? 'Fills' : 'Reviews'} · ${p.name}`}
          />
        ))}
        {match.people.length > MAX_NAMES && <span className="t-meta text-text-muted">+{match.people.length - MAX_NAMES}</span>}
      </span>
    );
  }
  const names = fillers(match.checklist).map((p) => p.name);
  if (!names.length) return <span className="t-meta text-text-muted">No one has had a run yet</span>;
  const shown = names.length <= MAX_NAMES ? names.join(', ') : `${names.slice(0, MAX_NAMES).join(', ')} +${names.length - MAX_NAMES}`;
  return <span className="line-clamp-1 t-meta text-text-muted" title={names.join(', ')}>{shown}</span>;
};

const PersonCard = ({ person }: { person: PersonSummary }) => (
  <div className="flex min-w-0 items-start gap-3 rounded-xl border border-border/60 bg-surface p-3">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-500/10 t-card font-display font-bold text-primary-700 dark:bg-primary-500/15 dark:text-primary-200" aria-hidden="true">
      {initials(person.name)}
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <span className="t-card font-display font-bold text-text">{person.name}</span>
        <span className="flex flex-wrap items-center gap-1.5 t-meta text-text-muted">
          <span className="font-semibold text-text">{plural(person.fills + person.reviews, 'checklist', 'checklists')}</span>
          {person.fills > 0 && <span>· fills {person.fills}</span>}
          {person.reviews > 0 && <span>· reviews {person.reviews}</span>}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {person.byFrequency.map((f) => <FrequencyBadge key={f.recurrence} recurrence={f.recurrence} suffix={String(f.count)} />)}
      </div>
    </div>
  </div>
);

const StateBadge = ({ active }: { active: boolean }) => <ReportBadge tone={active ? 'good' : 'muted'} dot label={active ? 'Live' : 'Paused'} />;

export const ChecklistFinder = ({
  checklists, isPending, isError, onRetry, search, onSearch, frequency, onFrequency, state, onState, role, onRole, onOpen,
}: ChecklistFinderProps) => {
  const query = search.trim();
  const personRole = query ? ROLE_TO_PERSON[role] : null;
  const inState = useMemo(
    () => (checklists ?? []).filter((c) => state === 'all' || (state === 'live' ? c.isActive : !c.isActive)),
    [checklists, state],
  );
  const searched = useMemo(() => matchChecklists(inState, search, personRole), [inState, search, personRole]);
  const counts = useMemo(() => {
    const map = new Map<ChecklistRecurrence, number>();
    for (const m of searched) map.set(m.checklist.recurrence, (map.get(m.checklist.recurrence) ?? 0) + 1);
    return map;
  }, [searched]);
  const shown = useMemo(() => (frequency ? searched.filter((m) => m.checklist.recurrence === frequency) : searched), [searched, frequency]);
  const groups = useMemo(() => groupByFrequency(shown), [shown]);
  const people = useMemo(() => summarizePeople(searched), [searched]);
  const frequencies = RECURRENCE_ORDER.filter((r) => counts.has(r) || r === frequency);
  const stateWord = state === 'all' ? '' : `${state} `;

  const applied = [
    ...(query ? [{ key: 'q', label: `"${query}"`, onRemove: () => onSearch('') }] : []),
    ...(frequency ? [{ key: 'freq', label: frequencyLabel(frequency), onRemove: () => onFrequency(null) }] : []),
    ...(state !== 'all' ? [{ key: 'state', label: state === 'live' ? 'Live only' : 'Paused only', onRemove: () => onState('all') }] : []),
    ...(personRole ? [{ key: 'role', label: role === 'fills' ? 'Fills' : 'Reviews', onRemove: () => onRole('any') }] : []),
  ];
  const clearAll = () => {
    onSearch('');
    onFrequency(null);
    onState('all');
    onRole('any');
  };

  return (
    <section aria-label="Find a checklist" className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
        <div className="flex items-stretch gap-2">
          <SearchBar key={search} value={search} onSubmit={onSearch} />
          <FiltersButton state={state} onState={onState} role={role} onRole={onRole} hasSearch={!!query} />
        </div>
        <div role="group" aria-label="Frequency" className="flex flex-wrap gap-1.5">
          <ToggleChip on={frequency === null} onClick={() => onFrequency(null)}>
            All <span className="tabular-nums opacity-70">{searched.length}</span>
          </ToggleChip>
          {frequencies.map((r) => (
            <ToggleChip key={r} on={frequency === r} onClick={() => onFrequency(frequency === r ? null : r)}>
              {frequencyLabel(r)} <span className="tabular-nums opacity-70">{counts.get(r) ?? 0}</span>
            </ToggleChip>
          ))}
        </div>
      </div>

      {query && people.length > 0 && people.length <= MAX_PEOPLE_CARDS && (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="People found">
          {people.map((p) => <PersonCard key={p.name} person={p} />)}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="t-meta font-medium text-text-secondary" aria-live="polite">
            {isPending ? 'Loading checklists…' : (
              <>
                <span className="font-display font-bold text-text">{shown.length.toLocaleString('en-IN')}</span> of {inState.length.toLocaleString('en-IN')} {stateWord}checklists
              </>
            )}
          </p>
          <AppliedFilters items={applied} onClearAll={clearAll} />
        </div>
        <Button variant="outline" onClick={() => onOpen(null)} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
          <Layers className="size-4" aria-hidden="true" />
          All submissions
        </Button>
      </div>

      {isPending ? (
        <TableSkeleton rows={8} label="Loading checklists" />
      ) : isError && !checklists ? (
        <InlineError message="Couldn't load the checklists." onRetry={onRetry} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={query ? `Nothing matches "${query}"` : `No ${stateWord}checklists`}
          description={query ? 'Try part of a name or the checklist ID, or reset the filters.' : 'Reset the filters or pick another frequency.'}
        />
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:hidden">
            {groups.map((g) => (
              <section key={g.recurrence} aria-label={frequencyLabel(g.recurrence)} className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2">
                  <FrequencyBadge recurrence={g.recurrence} />
                  <span className="t-meta font-semibold text-text-muted">{plural(g.items.length, 'checklist', 'checklists')}</span>
                </h3>
                <ul className="flex flex-col gap-2">
                  {g.items.map((m) => (
                    <li key={m.checklist.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(m.checklist.id)}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border/60 bg-surface p-3 text-left outline-none transition-colors duration-150 hover:border-primary-400/60 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-2">
                          <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{m.checklist.title}</span>
                          <PeopleLine match={m} />
                          <span className="flex flex-wrap items-center gap-1.5">
                            <StateBadge active={m.checklist.isActive} />
                            <ReportBadge tone="plain" icon={StoreIcon} label={String(m.checklist.storeCount)} />
                            <ReportBadge tone="plain" icon={UsersRound} label={String(fillers(m.checklist).length)} />
                            <span className="font-mono t-meta text-text-muted">{shortSubmissionId(m.checklist.id)}</span>
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-text-light" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className={cn(TABLE_FRAME_CLASS, 'hidden sm:block')}>
            <table className="w-full min-w-[52rem] border-separate border-spacing-0">
              <caption className="sr-only">Checklists by frequency</caption>
              <thead>
                <tr>
                  <th scope="col" className={cn(TH_CLASS, 'w-28 py-2.5')}>ID</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5')}>Checklist</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-24 py-2.5')}>State</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-20 py-2.5 text-right')}>People</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-20 py-2.5 text-right')}>Stores</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-20 py-2.5 text-right')}>Runs</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-32 py-2.5')}>Last run</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-10 py-2.5')}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g, gi) => (
                  <Fragment key={g.recurrence}>
                    <tr>
                      <th scope="colgroup" colSpan={8} className={cn('bg-surface-hover/60 px-3 py-2 text-left', gi > 0 && 'border-t border-border/60')}>
                        <span className="flex items-center gap-2">
                          <FrequencyBadge recurrence={g.recurrence} />
                          <span className="t-meta font-semibold text-text-muted">{plural(g.items.length, 'checklist', 'checklists')}</span>
                        </span>
                      </th>
                    </tr>
                    {g.items.map((m) => {
                      const open = () => onOpen(m.checklist.id);
                      return (
                        <tr
                          key={m.checklist.id}
                          tabIndex={0}
                          onClick={open}
                          onKeyDown={activateOnKey(open)}
                          aria-label={`Open submissions for ${m.checklist.title}`}
                          className={cn(TR_CLASS, 'border-b-0 [&>td]:border-t [&>td]:border-border/40')}
                        >
                          <td className={cn(CELL, 'whitespace-nowrap font-mono font-semibold text-primary-700 dark:text-primary-300')}>{shortSubmissionId(m.checklist.id)}</td>
                          <td className={cn(CELL, 'min-w-64')}>
                            <span className="flex flex-col gap-1.5">
                              <span className="font-display font-semibold leading-snug text-text">{m.checklist.title}</span>
                              <PeopleLine match={m} />
                            </span>
                          </td>
                          <td className={CELL}><StateBadge active={m.checklist.isActive} /></td>
                          <td className={cn(CELL, NUM_CLASS, 'text-text')}>{fillers(m.checklist).length || '-'}</td>
                          <td className={cn(CELL, NUM_CLASS, 'text-text')}>{m.checklist.storeCount || '-'}</td>
                          <td className={cn(CELL, NUM_CLASS, 'font-semibold text-text')}>{m.checklist.runs.toLocaleString('en-IN')}</td>
                          <td className={cn(CELL, 'whitespace-nowrap')}>{m.checklist.lastRunAt ? formatDay(m.checklist.lastRunAt) : <span className="text-text-muted">Not yet</span>}</td>
                          <td className={cn(CELL, 'text-text-light')}><ChevronRight className="size-4" aria-hidden="true" /></td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
