import { Fragment, useMemo } from 'react';
import { ChevronRight, ClipboardList, Layers, Store as StoreIcon, UsersRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, EmptyState, InlineError, SearchField, Segmented, ToggleChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TD_CLASS, TR_CLASS, NUM_CLASS, TableSkeleton, activateOnKey } from '../../../components/dataTable';
import type { SubmissionChecklistOption } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { ReportBadge } from './ReportBadge';
import { groupByFrequency, matchChecklists, summarizePeople, type ChecklistMatch, type PersonSummary } from './checklistSearch';
import { formatDay, shortSubmissionId } from './submissionFormat';

export type FinderState = 'all' | 'live' | 'paused';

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
  onOpen: (id: string | null) => void;
}

const STATE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'paused', label: 'Paused' },
] as const;

const CELL = cn(TD_CLASS, 'py-2 pointer-coarse:py-2.5');
const MAX_NAMES = 2;
/** More than this many people matching means the search is a fragment, not a person. */
const MAX_PEOPLE_CARDS = 3;

const frequencyLabel = (r: ChecklistRecurrence) => RECURRENCE_LABEL[r] ?? r;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
const fillers = (c: SubmissionChecklistOption) => c.people.filter((p) => p.role === 'assignee');

/** Under the title: who the search found and in what role, otherwise who fills it. */
const PeopleLine = ({ match }: { match: ChecklistMatch }) => {
  if (match.people.length) {
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        {match.people.slice(0, MAX_NAMES).map((p) => (
          <span key={p.name} className="inline-flex items-center gap-1.5 t-meta text-text">
            <ReportBadge tone={p.role === 'assignee' ? 'good' : 'info'} label={p.role === 'assignee' ? 'Fills' : 'Reviews'} className="h-5 px-1.5" />
            <span className="font-semibold">{p.name}</span>
          </span>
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
  <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border/60 bg-surface p-3">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-500/10 t-card font-display font-bold text-primary-700 dark:bg-primary-500/15 dark:text-primary-200" aria-hidden="true">
      {initials(person.name)}
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="t-card font-display font-bold text-text">{person.name}</span>
        <span className="t-meta text-text-muted">
          {plural(person.fills + person.reviews, 'checklist', 'checklists')}
          {person.fills > 0 && ` · fills ${person.fills}`}
          {person.reviews > 0 && ` · reviews ${person.reviews}`}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {person.byFrequency.map((f) => (
          <ReportBadge key={f.recurrence} tone="plain" label={`${frequencyLabel(f.recurrence)} ${f.count}`} className="h-5 px-1.5" />
        ))}
      </div>
    </div>
  </div>
);

const StateBadge = ({ active }: { active: boolean }) =>
  active ? <ReportBadge tone="good" label="Live" /> : <ReportBadge tone="muted" label="Paused" />;

export const ChecklistFinder = ({
  checklists, isPending, isError, onRetry, search, onSearch, frequency, onFrequency, state, onState, onOpen,
}: ChecklistFinderProps) => {
  const inState = useMemo(
    () => (checklists ?? []).filter((c) => state === 'all' || (state === 'live' ? c.isActive : !c.isActive)),
    [checklists, state],
  );
  const searched = useMemo(() => matchChecklists(inState, search), [inState, search]);
  const counts = useMemo(() => {
    const map = new Map<ChecklistRecurrence, number>();
    for (const m of searched) map.set(m.checklist.recurrence, (map.get(m.checklist.recurrence) ?? 0) + 1);
    return map;
  }, [searched]);
  const shown = useMemo(() => (frequency ? searched.filter((m) => m.checklist.recurrence === frequency) : searched), [searched, frequency]);
  const groups = useMemo(() => groupByFrequency(shown), [shown]);
  const people = useMemo(() => summarizePeople(searched), [searched]);
  const frequencies = RECURRENCE_ORDER.filter((r) => counts.has(r) || r === frequency);
  const query = search.trim();
  const stateWord = state === 'all' ? '' : `${state} `;

  return (
    <section aria-label="Find a checklist" className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <SearchField
            value={search}
            onChange={onSearch}
            label="Search checklists"
            placeholder="Search a person, checklist or ID"
            className="sm:max-w-lg"
          />
          <Segmented label="Checklist state" options={STATE_OPTIONS} value={state} onChange={onState} className="self-start sm:self-auto" />
        </div>
        <div role="group" aria-label="Frequency" className="flex flex-wrap gap-1.5 border-t border-border/50 pt-3">
          <ToggleChip on={frequency === null} onClick={() => onFrequency(null)}>All frequencies · {searched.length}</ToggleChip>
          {frequencies.map((r) => (
            <ToggleChip key={r} on={frequency === r} onClick={() => onFrequency(frequency === r ? null : r)}>
              {frequencyLabel(r)} · {counts.get(r) ?? 0}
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
        <p className="flex flex-wrap items-center gap-2 t-meta font-medium text-text-secondary" aria-live="polite">
          <span>
            {isPending ? 'Loading checklists…' : (
              <>
                <span className="font-display font-bold text-text">{shown.length.toLocaleString('en-IN')}</span> of {inState.length.toLocaleString('en-IN')} {stateWord}checklists
                {query && <> for <span className="font-semibold text-text">"{query}"</span></>}
              </>
            )}
          </span>
          {query && (
            <button type="button" onClick={() => onSearch('')} className="cursor-pointer rounded font-semibold text-primary-700 underline-offset-2 outline-none transition-colors duration-150 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300">
              Clear search
            </button>
          )}
        </p>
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
          description={query ? 'Try part of a name, the checklist ID, or switch to All.' : 'Switch to All, or pick another frequency.'}
        />
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:hidden">
            {groups.map((g) => (
              <section key={g.recurrence} aria-label={frequencyLabel(g.recurrence)} className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 t-meta font-display font-bold uppercase tracking-wide text-text-secondary">
                  {frequencyLabel(g.recurrence)}
                  <span className="font-semibold text-text-muted">{g.items.length}</span>
                </h3>
                <ul className="flex flex-col gap-2">
                  {g.items.map((m) => (
                    <li key={m.checklist.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(m.checklist.id)}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border/60 bg-surface p-3 text-left outline-none transition-colors duration-150 hover:border-primary-400/60 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{m.checklist.title}</span>
                          <PeopleLine match={m} />
                          <span className="flex flex-wrap items-center gap-1.5">
                            {!m.checklist.isActive && <StateBadge active={false} />}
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
                {groups.map((g) => (
                  <Fragment key={g.recurrence}>
                    <tr>
                      <th scope="colgroup" colSpan={8} className="border-t border-border/60 bg-surface-hover/70 px-3 py-1.5 text-left first:border-t-0">
                        <span className="flex items-center gap-2 t-meta font-display font-bold uppercase tracking-wide text-text-secondary">
                          {frequencyLabel(g.recurrence)}
                          <span className="font-semibold normal-case tracking-normal text-text-muted">{plural(g.items.length, 'checklist', 'checklists')}</span>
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
                            <span className="flex flex-col gap-1">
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
