import { Fragment, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronRight, ClipboardCheck, ClipboardList, Eye, FileDown, Layers, ListChecks, Search, SlidersHorizontal, Store as StoreIcon, UsersRound, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Button, CountBadge, EmptyState, InlineError, Segmented, ToggleChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TD_CLASS, TR_CLASS, NUM_CLASS, TableSkeleton, activateOnKey } from '../../../components/dataTable';
import { PickerShell } from '../../../components/dateTime/PickerShell';
import type { SubmissionChecklistOption } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { FrequencyBadge, ReportBadge } from './ReportBadge';
import { groupByFrequency, matchChecklists, suggest, summarizePeople, type ChecklistMatch, type PersonRole, type PersonSummary, type Suggestion } from './checklistSearch';
import { formatRunDay, shortSubmissionId } from './submissionFormat';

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
  /** One person's runs across every checklist, following the picked role and frequency. */
  onPerson: (person: PersonSummary, target: 'runs' | 'pdf') => void;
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

/** Bolds the part of `text` the user typed, so a suggestion shows why it matched. */
const Highlight = ({ text, needle }: { text: string; needle: string }) => {
  const at = needle ? text.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-bold text-primary-700 dark:text-primary-300">{text.slice(at, at + needle.length)}</mark>
      {text.slice(at + needle.length)}
    </>
  );
};

const SuggestionRow = ({ item, needle }: { item: Suggestion; needle: string }) =>
  item.kind === 'person' ? (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-500/10 t-meta font-display font-bold text-primary-700 dark:bg-primary-500/15 dark:text-primary-200" aria-hidden="true">
        {initials(item.name)}
      </span>
      <span className="min-w-0 flex-1 text-sm font-medium text-text"><Highlight text={item.name} needle={needle} /></span>
      <span className="shrink-0 t-meta text-text-muted">{plural(item.count, 'checklist', 'checklists')}</span>
    </>
  ) : (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-hover text-text-secondary" aria-hidden="true">
        <ClipboardList className="size-4" />
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium leading-snug text-text"><Highlight text={item.title} needle={needle} /></span>
      <FrequencyBadge recurrence={item.recurrence} />
    </>
  );

/**
 * Typing shows suggestions; the list below changes only on Search, Enter or picking a suggestion.
 * A person fills the search with their name, a checklist opens its submissions. The parent keys
 * this by the applied search so it resets with it.
 */
const SearchBar = ({ value, onSubmit, checklists, onOpen }: {
  value: string;
  onSubmit: (value: string) => void;
  checklists: SubmissionChecklistOption[];
  onOpen: (id: string) => void;
}) => {
  const [draft, setDraft] = useState(value);
  // Follow a search applied from outside (a removed chip, Back) without remounting, so focus stays in the box.
  const [applied, setApplied] = useState(value);
  if (applied !== value) {
    setApplied(value);
    setDraft(value);
  }
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const needle = draft.trim();
  const items = useMemo(() => (open && needle && needle !== value ? suggest(checklists, needle) : []), [open, needle, value, checklists]);
  const current = active < items.length ? active : -1;
  const firstChecklist = items.findIndex((i) => i.kind === 'checklist');

  const clear = () => {
    setDraft('');
    onSubmit('');
  };
  const pick = (item: Suggestion) => {
    setOpen(false);
    if (item.kind === 'checklist') {
      onOpen(item.id);
      return;
    }
    setDraft(item.name);
    onSubmit(item.name);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      // -1 is the text box itself; moving past either end wraps through it.
      const next = current + (e.key === 'ArrowDown' ? 1 : -1);
      setActive(next < -1 ? items.length - 1 : next >= items.length ? -1 : next);
      return;
    }
    if (e.key === 'Enter' && current >= 0) {
      e.preventDefault();
      pick(items[current]);
      return;
    }
    if (e.key !== 'Escape') return;
    if (items.length) {
      e.preventDefault();
      setOpen(false);
    } else if (draft) {
      e.preventDefault();
      clear();
    }
  };

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        onSubmit(needle);
      }}
      className="flex min-w-0 flex-1 items-stretch sm:max-w-xl"
    >
      <div className="flex min-w-0 flex-1">
        <label className="relative flex min-w-0 flex-1">
          <span className="sr-only">Search a person, checklist or ID</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <input
            type="search"
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={current >= 0 ? `${listId}-${current}` : undefined}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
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
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          hidden={!items.length}
          className="absolute top-[calc(100%+0.375rem)] right-0 left-0 z-30 flex max-h-[min(24rem,60vh)] flex-col gap-0.5 overflow-y-auto rounded-xl border border-border bg-surface p-1.5 sm:right-auto sm:w-[min(40rem,100%)]"
        >
          {items.map((item, i) => (
            <Fragment key={`${item.kind}:${item.id}`}>
              {(i === 0 || i === firstChecklist) && (
                <li role="presentation" className="px-2 pt-1.5 pb-1 t-meta font-display font-semibold text-text-muted">
                  {item.kind === 'person' ? 'People' : 'Checklists'}
                </li>
              )}
              <li
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === current}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(item)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 transition-colors duration-150 ease-out',
                  i === current ? 'bg-primary-500/10 dark:bg-primary-500/15' : 'hover:bg-surface-hover',
                )}
              >
                <SuggestionRow item={item} needle={needle} />
              </li>
            </Fragment>
          ))}
        </ul>
      </div>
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

const fillerNames = (c: SubmissionChecklistOption, max = MAX_NAMES) => {
  const names = fillers(c).map((p) => p.name);
  return { all: names.join(', '), shown: names.length <= max ? names.join(', ') : `${names.slice(0, max).join(', ')} +${names.length - max}` };
};

/**
 * Under the title. One person searched: their role, and who fills it when they only review it.
 * Several people: each match with their role. No search: who fills it.
 */
const PeopleLine = ({ match, single }: { match: ChecklistMatch; single: boolean }) => {
  const names = fillerNames(match.checklist);
  if (single && match.people.length) {
    const fills = match.people[0].role === 'assignee';
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        <ReportBadge tone={fills ? 'good' : 'info'} icon={fills ? ClipboardCheck : Eye} label={fills ? 'Fills' : 'Reviews'} />
        {!fills && names.shown && <span className="t-meta text-text-muted" title={names.all}>Filled by {names.shown}</span>}
      </span>
    );
  }
  if (match.people.length) {
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        {match.people.slice(0, MAX_NAMES).map((p) => (
          <ReportBadge
            key={p.id}
            tone={p.role === 'assignee' ? 'good' : 'info'}
            icon={p.role === 'assignee' ? ClipboardCheck : Eye}
            label={`${p.role === 'assignee' ? 'Fills' : 'Reviews'} · ${p.name}`}
          />
        ))}
        {match.people.length > MAX_NAMES && <span className="t-meta text-text-muted">+{match.people.length - MAX_NAMES}</span>}
      </span>
    );
  }
  if (!names.shown) return <span className="t-meta text-text-muted">No one has had a run yet</span>;
  return <span className="line-clamp-1 t-meta text-text-muted" title={names.all}>{names.shown}</span>;
};

const RoleStat = ({ on, label, value, icon: Icon, onClick }: { on: boolean; label: string; value: number; icon: LucideIcon; onClick: () => void }) => (
  <button
    type="button"
    aria-pressed={on}
    disabled={!on && value === 0}
    onClick={onClick}
    className={cn(
      'flex min-h-11 min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left outline-none transition-all duration-200 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50',
      on ? 'border-primary-500/50 bg-primary-500/10 dark:bg-primary-500/15' : 'border-border/70 bg-surface hover:border-border-hover',
    )}
  >
    <span className={cn('flex items-center gap-1.5 t-meta font-display font-semibold', on ? 'text-primary-700 dark:text-primary-200' : 'text-text-secondary')}>
      <Icon className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      {label}
    </span>
    <span className={cn('t-stat font-figure tabular-nums', on ? 'text-primary-700 dark:text-primary-200' : 'text-text')}>{value.toLocaleString('en-IN')}</span>
  </button>
);

interface PersonCardProps {
  /** Every checklist the person is on, whatever role is picked: the role buttons always show both. */
  person: PersonSummary;
  /** The same person inside the picked role: the frequency buttons follow it. */
  inRole: PersonSummary | undefined;
  wide: boolean;
  role: FinderRole;
  onRole: (value: FinderRole) => void;
  frequency: ChecklistRecurrence | null;
  onFrequency: (value: ChecklistRecurrence | null) => void;
  onPerson: (target: 'runs' | 'pdf') => void;
}

/** Who the search found, and the controls to narrow the list to what they fill, review or run daily. */
const PersonCard = ({ person, inRole, wide, role, onRole, frequency, onFrequency, onPerson }: PersonCardProps) => {
  const total = person.fills + person.reviews;
  const paused = total - person.live;
  const byFrequency = inRole?.byFrequency ?? [];
  const roleTotal = inRole ? inRole.fills + inRole.reviews : 0;
  return (
    <article aria-label={person.name} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <header className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-500/10 t-card font-display font-bold text-primary-700 dark:bg-primary-500/15 dark:text-primary-200" aria-hidden="true">
            {initials(person.name)}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="t-card font-display font-bold text-text">{person.name}</h3>
            <p className="flex flex-wrap items-center gap-x-1.5 t-meta text-text-muted">
              <span>{person.lastRunAt ? `Last run ${formatRunDay(person.lastRunAt)}` : 'No runs yet'}</span>
              {paused > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{paused} paused</span>
                </>
              )}
            </p>
          </div>
        </header>
        <div className="flex w-full gap-2 sm:w-auto">
          <Button variant="outline" onClick={() => onPerson('runs')} disabled={!roleTotal} className="h-10 flex-1 gap-1.5 font-display pointer-coarse:h-11 sm:flex-none">
            <Layers className="size-4" aria-hidden="true" />
            View runs
          </Button>
          <Button variant="primary" onClick={() => onPerson('pdf')} disabled={!roleTotal} aria-label={`Download PDF of ${person.name}'s runs`} className="h-10 flex-1 gap-1.5 font-display pointer-coarse:h-11 sm:flex-none">
            <FileDown className="size-4" aria-hidden="true" />
            Download PDF
          </Button>
        </div>
      </div>

      <div className={cn('flex flex-col gap-3', wide && 'lg:flex-row lg:items-center lg:gap-6')}>
        <div role="group" aria-label={`${person.name}'s role`} className={cn('grid grid-cols-3 gap-2', wide && 'lg:w-[25rem] lg:shrink-0')}>
          <RoleStat on={role === 'any'} label="All" value={total} icon={ListChecks} onClick={() => onRole('any')} />
          <RoleStat on={role === 'fills'} label="Fills" value={person.fills} icon={ClipboardCheck} onClick={() => onRole(role === 'fills' ? 'any' : 'fills')} />
          <RoleStat on={role === 'reviews'} label="Reviews" value={person.reviews} icon={Eye} onClick={() => onRole(role === 'reviews' ? 'any' : 'reviews')} />
        </div>

        <div role="group" aria-label="Frequency" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {byFrequency.length > 1 && (
            <FrequencyToggle on={frequency === null} onClick={() => onFrequency(null)}>
              <ReportBadge tone="plain" label={`All ${roleTotal}`} />
            </FrequencyToggle>
          )}
          {byFrequency.map((f) => (
            <FrequencyToggle key={f.recurrence} on={frequency === f.recurrence} dim={frequency !== null && frequency !== f.recurrence} onClick={() => onFrequency(frequency === f.recurrence ? null : f.recurrence)}>
              <FrequencyBadge recurrence={f.recurrence} suffix={String(f.count)} />
            </FrequencyToggle>
          ))}
          {!byFrequency.length && <span className="t-meta text-text-muted">No checklists in this role</span>}
        </div>
      </div>
    </article>
  );
};

/** A frequency badge that filters the list: ring when on, faded while another one is on. */
const FrequencyToggle = ({ on, dim = false, onClick, children }: { on: boolean; dim?: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cn(
      'flex cursor-pointer items-center rounded-full p-0.5 outline-none transition-all duration-200 ease-out active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11',
      on ? '[&>span]:outline-2 [&>span]:outline-offset-2 [&>span]:outline-primary-500/70' : 'hover:opacity-80',
      dim && 'opacity-50',
    )}
  >
    {children}
  </button>
);

const StateBadge = ({ active }: { active: boolean }) => <ReportBadge tone={active ? 'good' : 'muted'} label={active ? 'Live' : 'Paused'} />;

export const ChecklistFinder = ({
  checklists, isPending, isError, onRetry, search, onSearch, frequency, onFrequency, state, onState, role, onRole, onOpen, onPerson,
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
  // The card's role buttons count every role, so they come from an unfiltered match.
  const people = useMemo(() => summarizePeople(personRole ? matchChecklists(inState, search) : searched), [inState, search, personRole, searched]);
  const peopleInRole = useMemo(() => (personRole ? summarizePeople(searched) : people), [personRole, searched, people]);
  const showCards = !!query && people.length > 0 && people.length <= MAX_PEOPLE_CARDS;
  const single = showCards && people.length === 1;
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
        {/* The suggestion list anchors to this row, so on a phone it spans the search and Filters. */}
        <div className="relative flex items-stretch gap-2">
          <SearchBar value={search} onSubmit={onSearch} checklists={checklists ?? []} onOpen={onOpen} />
          <FiltersButton state={state} onState={onState} role={role} onRole={onRole} hasSearch={!!query} />
        </div>
        {!showCards && searched.length > 0 && (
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
        )}
      </div>

      {showCards && (
        <div className={cn('grid grid-cols-1 gap-3', !single && 'md:grid-cols-2 xl:grid-cols-3')} aria-label="People found">
          {people.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              inRole={peopleInRole.find((x) => x.id === p.id)}
              onPerson={(target) => onPerson(p, target)}
              wide={single}
              role={role}
              onRole={onRole}
              frequency={frequency}
              onFrequency={onFrequency}
            />
          ))}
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
          action={applied.length ? { label: 'Clear search and filters', icon: X, onClick: clearAll } : undefined}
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
                          <PeopleLine match={m} single={single} />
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
                              <PeopleLine match={m} single={single} />
                            </span>
                          </td>
                          <td className={CELL}><StateBadge active={m.checklist.isActive} /></td>
                          <td className={cn(CELL, NUM_CLASS, 'text-text')}>{fillers(m.checklist).length || '-'}</td>
                          <td className={cn(CELL, NUM_CLASS, 'text-text')}>{m.checklist.storeCount || '-'}</td>
                          <td className={cn(CELL, NUM_CLASS, 'font-semibold text-text')}>{m.checklist.runs.toLocaleString('en-IN')}</td>
                          <td className={cn(CELL, 'whitespace-nowrap')}>{m.checklist.lastRunAt ? formatRunDay(m.checklist.lastRunAt) : <span className="text-text-muted">Not yet</span>}</td>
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
