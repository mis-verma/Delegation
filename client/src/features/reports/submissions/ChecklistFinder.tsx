import { useMemo } from 'react';
import { ChevronRight, ClipboardList, Layers, Store as StoreIcon, UsersRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, EmptyState, InlineError, SearchField, Segmented, ToggleChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TD_CLASS, TR_CLASS, NUM_CLASS, TableSkeleton, activateOnKey } from '../../../components/dataTable';
import type { SubmissionChecklistOption } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { ReportBadge } from './ReportBadge';
import { formatDay, shortSubmissionId } from './submissionFormat';

export type FinderState = 'live' | 'paused';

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
  { value: 'live', label: 'Live' },
  { value: 'paused', label: 'Paused' },
] as const;

const CELL = cn(TD_CLASS, 'py-2 pointer-coarse:py-2.5');
const MAX_NAMES = 2;

type Match = { checklist: SubmissionChecklistOption; people: string[] };

/** Matches a checklist by its name or ID, or by the name of anyone it is assigned to. */
const matchChecklists = (list: SubmissionChecklistOption[], search: string): Match[] => {
  const needle = search.trim().toLowerCase();
  if (!needle) return list.map((checklist) => ({ checklist, people: [] }));
  const out: Match[] = [];
  for (const checklist of list) {
    const people = checklist.assignees.filter((name) => name.toLowerCase().includes(needle));
    const byName = checklist.title.toLowerCase().includes(needle) || shortSubmissionId(checklist.id).toLowerCase().includes(needle);
    if (byName || people.length) out.push({ checklist, people });
  }
  return out;
};

const peopleLine = (names: string[]) =>
  names.length <= MAX_NAMES ? names.join(', ') : `${names.slice(0, MAX_NAMES).join(', ')} +${names.length - MAX_NAMES}`;

const frequencyLabel = (r: ChecklistRecurrence) => RECURRENCE_LABEL[r] ?? r;

const PeopleNote = ({ match }: { match: Match }) => {
  const names = match.people.length ? match.people : match.checklist.assignees;
  if (!names.length) return <span className="text-text-muted">No one named; goes by role</span>;
  return (
    <span className={cn('line-clamp-1', match.people.length ? 'font-semibold text-primary-700 dark:text-primary-300' : 'text-text-muted')} title={names.join(', ')}>
      {match.people.length ? 'Assigned to ' : ''}{peopleLine(names)}
    </span>
  );
};

export const ChecklistFinder = ({
  checklists, isPending, isError, onRetry, search, onSearch, frequency, onFrequency, state, onState, onOpen,
}: ChecklistFinderProps) => {
  const inState = useMemo(
    () => (checklists ?? []).filter((c) => (state === 'live' ? c.isActive : !c.isActive)),
    [checklists, state],
  );
  const searched = useMemo(() => matchChecklists(inState, search), [inState, search]);
  const counts = useMemo(() => {
    const map = new Map<ChecklistRecurrence, number>();
    for (const m of searched) map.set(m.checklist.recurrence, (map.get(m.checklist.recurrence) ?? 0) + 1);
    return map;
  }, [searched]);
  const shown = frequency ? searched.filter((m) => m.checklist.recurrence === frequency) : searched;
  const frequencies = RECURRENCE_ORDER.filter((r) => counts.has(r) || r === frequency);
  const query = search.trim();

  return (
    <section aria-label="Find a checklist" className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SearchField
            value={search}
            onChange={onSearch}
            label="Search checklists"
            placeholder="Search a checklist, ID or person's name"
            className="sm:max-w-md"
          />
          <Segmented label="Checklist state" options={STATE_OPTIONS} value={state} onChange={onState} />
        </div>
        <div role="group" aria-label="Frequency" className="flex flex-wrap gap-1.5">
          <ToggleChip on={frequency === null} onClick={() => onFrequency(null)}>All · {searched.length}</ToggleChip>
          {frequencies.map((r) => (
            <ToggleChip key={r} on={frequency === r} onClick={() => onFrequency(frequency === r ? null : r)}>
              {frequencyLabel(r)} · {counts.get(r) ?? 0}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-2 t-meta font-medium text-text-secondary" aria-live="polite">
          <span>{isPending ? 'Loading checklists…' : (
            <>
              <span className="font-display font-bold text-text">{shown.length}</span> of {inState.length} {state} checklists
              {query && <> for <span className="font-semibold text-text">"{query}"</span></>}
            </>
          )}</span>
          {query && (
            <button type="button" onClick={() => onSearch('')} className="cursor-pointer rounded font-semibold text-primary-700 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300">
              Clear search
            </button>
          )}
        </p>
        <Button variant="outline" onClick={() => onOpen(null)} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
          <Layers className="size-4" aria-hidden="true" />
          Every checklist's submissions
        </Button>
      </div>

      {isPending ? (
        <TableSkeleton rows={8} label="Loading checklists" />
      ) : isError && !checklists ? (
        <InlineError message="Couldn't load the checklists." onRetry={onRetry} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={query ? `Nothing matches "${query}"` : `No ${state} checklists`}
          description={query ? 'Try part of the name, the ID, or a person it is assigned to.' : 'Switch between Live and Paused, or pick another frequency.'}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-2 sm:hidden">
            {shown.map((m) => (
              <li key={m.checklist.id}>
                <button
                  type="button"
                  onClick={() => onOpen(m.checklist.id)}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border/60 bg-surface p-3 text-left outline-none transition-colors duration-150 hover:border-primary-400/60 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="t-card font-display font-semibold leading-snug text-text">{m.checklist.title}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <ReportBadge tone="info" label={frequencyLabel(m.checklist.recurrence)} />
                      <ReportBadge tone="plain" icon={StoreIcon} label={String(m.checklist.storeCount)} />
                      <ReportBadge tone="plain" icon={UsersRound} label={String(m.checklist.assignees.length)} />
                      <span className="font-mono t-meta text-text-muted">{shortSubmissionId(m.checklist.id)}</span>
                    </span>
                    <span className="t-meta"><PeopleNote match={m} /></span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-text-light" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <div className={cn(TABLE_FRAME_CLASS, 'hidden sm:block')}>
            <table className="w-full min-w-[52rem] border-separate border-spacing-0">
              <caption className="sr-only">Checklists</caption>
              <thead>
                <tr>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5')}>ID</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5')}>Checklist</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5')}>Frequency</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5 text-right')}>People</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5 text-right')}>Stores</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5 text-right')}>Runs</th>
                  <th scope="col" className={cn(TH_CLASS, 'py-2.5')}>Last run</th>
                  <th scope="col" className={cn(TH_CLASS, 'w-10 py-2.5')}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => {
                  const open = () => onOpen(m.checklist.id);
                  return (
                    <tr
                      key={m.checklist.id}
                      tabIndex={0}
                      onClick={open}
                      onKeyDown={activateOnKey(open)}
                      aria-label={`Open submissions for ${m.checklist.title}`}
                      className={cn(TR_CLASS, 'border-b-0 [&>td]:border-t [&>td]:border-border/40 first:[&>td]:border-t-0')}
                    >
                      <td className={cn(CELL, 'whitespace-nowrap font-mono font-semibold text-primary-700 dark:text-primary-300')}>{shortSubmissionId(m.checklist.id)}</td>
                      <td className={cn(CELL, 'min-w-64')}>
                        <span className="flex flex-col gap-0.5">
                          <span className="font-display font-semibold leading-snug text-text">{m.checklist.title}</span>
                          <PeopleNote match={m} />
                        </span>
                      </td>
                      <td className={CELL}><ReportBadge tone="info" label={frequencyLabel(m.checklist.recurrence)} /></td>
                      <td className={cn(CELL, NUM_CLASS, 'text-text')}>{m.checklist.assignees.length || '-'}</td>
                      <td className={cn(CELL, NUM_CLASS, 'text-text')}>{m.checklist.storeCount || '-'}</td>
                      <td className={cn(CELL, NUM_CLASS, 'font-semibold text-text')}>{m.checklist.runs.toLocaleString('en-IN')}</td>
                      <td className={cn(CELL, 'whitespace-nowrap')}>{m.checklist.lastRunAt ? formatDay(m.checklist.lastRunAt) : <span className="text-text-muted">Not yet</span>}</td>
                      <td className={cn(CELL, 'text-text-light')}><ChevronRight className="size-4" aria-hidden="true" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
