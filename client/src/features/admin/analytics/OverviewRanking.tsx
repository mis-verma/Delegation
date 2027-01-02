import { memo, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { ArrowDown, ArrowUp, Building2, ChevronRight, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, PANEL_CLASS, SlidingTabs, Skeleton, TabSlide, type SlidingTabOption, CountPct } from '../../../components';
import type { ExplorerRow, ExplorerView } from '../../../api/scores';
import { exportTitle } from '../../../lib/exportTable';
import { formatPctFixed } from '../../../lib/percent';
import { DashCardLink } from '../../dashboard/DashCardHeader';
import { TONE_TEXT, toneOf } from '../../dashboard/scoreTone';
import { exportRowsFor } from '../../scores/scoreExport';
import { asTrailItem, modulesForFilter, serializeTrail } from '../../scores/scoresDisplay';
import { useScoreExplorer } from '../../scores/useScoreExplorer';
import { SectionExport } from './ExportRegistry';
import type { OverviewScoreWindow } from './useOverviewScores';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

type Group = 'department' | 'store';
type SortKey = 'overall' | 'checklist' | 'ticket' | 'delegation' | 'due' | 'name';

const SHOWN = 8;
const GROUPS: readonly SlidingTabOption<Group>[] = [
  { value: 'department', label: 'Departments' },
  { value: 'store', label: 'Stores' },
];
const COLUMNS: readonly { key: SortKey; label: string }[] = [
  { key: 'checklist', label: 'Checklists' },
  { key: 'ticket', label: 'Tickets' },
  { key: 'delegation', label: 'Delegations' },
  { key: 'due', label: 'Due' },
  { key: 'overall', label: 'Score' },
];

const valueOf = (row: ExplorerRow, key: SortKey): number | string | null => {
  if (key === 'name') return row.name;
  if (key === 'overall') return row.overall;
  if (key === 'due') return row.totalDue;
  return row[key].score;
};

interface SortHeadProps {
  label: string;
  dir: 'asc' | 'desc' | null;
  onSort: () => void;
  className?: string;
}

const SortHead = ({ label, dir, onSort, className }: SortHeadProps) => (
  <th scope="col" aria-sort={dir === null ? 'none' : dir === 'asc' ? 'ascending' : 'descending'} className={cn('px-2 text-right font-normal', className)}>
    <button type="button" onClick={onSort} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md t-meta font-display font-semibold text-text-muted outline-none transition-colors duration-150 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/50">
      {label}
      {dir === 'asc' && <ArrowUp className="size-3" aria-hidden="true" />}
      {dir === 'desc' && <ArrowDown className="size-3" aria-hidden="true" />}
    </button>
  </th>
);

/** Departments or stores, lowest score on top. A row opens the people behind it. */
export const OverviewRanking = memo(({ scoreWindow }: { scoreWindow: OverviewScoreWindow }) => {
  const { from, to } = scoreWindow;
  const navigate = useNavigate();
  const [group, setGroup] = useKeptOnBack<Group>('ranking:group', 'department');
  const [sort, setSort] = useKeptOnBack<{ key: SortKey; dir: 'asc' | 'desc' }>('ranking:sort', { key: 'overall', dir: 'asc' });
  const query = useScoreExplorer({ from, to, view: group });
  const data = query.data?.view === group ? query.data : undefined;

  const rows = useMemo(() => {
    const factor = sort.dir === 'asc' ? 1 : -1;
    return (data?.rows ?? []).filter((r) => r.rankable && r.totalDue > 0).sort((a, b) => {
      const x = valueOf(a, sort.key);
      const y = valueOf(b, sort.key);
      if (x === null && y === null) return a.name.localeCompare(b.name);
      if (x === null) return 1;
      if (y === null) return -1;
      if (typeof x === 'string' || typeof y === 'string') return String(x).localeCompare(String(y)) * factor;
      return (x - y) * factor || a.name.localeCompare(b.name);
    });
  }, [data, sort]);

  const dirOf = (key: SortKey) => (sort.key === key ? sort.dir : null);
  const sortBy = (key: SortKey) => setSort((cur) => (cur.key === key ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const open = (row: ExplorerRow) => {
    const item = asTrailItem(row);
    const trail = item && serializeTrail([item]);
    const next: ExplorerView = group === 'department' ? 'person' : 'department';
    void navigate(`/admin/scores?${new URLSearchParams({ view: next, from, to, ...(trail ? { trail } : {}) }).toString()}`, { viewTransition: true });
  };

  const noun = group === 'department' ? 'departments' : 'stores';

  return (
    <section aria-label={`Lowest ${noun}`} className={cn(PANEL_CLASS, 'flex min-w-0 flex-col overflow-hidden')}>
      <div className="flex items-center justify-between gap-2 p-4">
        <SlidingTabs label="Rank by" value={group} options={GROUPS} onChange={setGroup} size="sm" />
        <DashCardLink to={`/admin/scores?${new URLSearchParams({ view: group, from, to }).toString()}`} label={`Open every ${group} score`}>All<span className="max-sm:hidden"> {noun}</span></DashCardLink>
      </div>
      <SectionExport
        disabled={rows.length === 0}
        aria-label={`Export the ${noun}`}
        filename={`overview-${noun}`}
        sheetName={group === 'department' ? 'Departments' : 'Stores'}
        title={exportTitle({ what: `Overview, ${noun}`, from, to, period: scoreWindow.label })}
        getRows={() => exportRowsFor(group, rows, modulesForFilter(undefined))}
      />
      {query.isError && !data ? (
        <div className="px-4 pb-4"><InlineError message="Couldn't load the ranking." onRetry={() => void query.refetch()} /></div>
      ) : !data ? (
        <div className="flex flex-col gap-2 px-4 pb-4" role="status" aria-label="Loading the ranking">
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 rounded-xl" />)}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 pb-4"><EmptyState size="compact" icon={group === 'department' ? Building2 : Store} title="Nothing was due" description="No scores for this period yet." /></div>
      ) : (
        <TabSlide at={GROUPS.findIndex((g) => g.value === group)}>
        <table className="w-full border-collapse">
          <caption className="sr-only">Scores by {group}, sortable</caption>
          <thead className="border-y border-border/60 max-sm:sr-only">
            <tr>
              <SortHead label="Name" dir={dirOf('name')} onSort={() => sortBy('name')} className="pl-4 text-left" />
              {COLUMNS.map((c) => <SortHead key={c.key} label={c.label} dir={dirOf(c.key)} onSort={() => sortBy(c.key)} />)}
              <th scope="col"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60 max-sm:border-t max-sm:border-border/60">
            {rows.slice(0, SHOWN).map((row) => (
              <tr key={row.id} onClick={() => open(row)} className="cursor-pointer transition-colors duration-150 hover:bg-surface-hover/50 active:bg-surface-hover">
                <th scope="row" className="py-1 pl-4 pr-2 text-left font-normal">
                  <button type="button" onClick={(e) => { e.stopPropagation(); open(row); }} className="flex min-h-11 w-full cursor-pointer items-center rounded-md text-left t-card font-display font-semibold leading-snug text-text outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50">
                    <span className="line-clamp-2">{row.name}</span>
                  </button>
                </th>
                {(['checklist', 'ticket', 'delegation'] as const).map((m) => (
                  <td key={m} className={cn('px-2 text-right t-meta font-medium tabular-nums max-sm:hidden', row[m].score === null ? 'text-text-light' : 'text-text-secondary')}>{formatPctFixed(row[m].score)}</td>
                ))}
                <td className="px-2 text-right t-meta font-medium tabular-nums text-text-secondary max-sm:hidden">{row.totalDue}</td>
                <td className={cn('px-2 text-right t-card font-display font-bold tabular-nums', TONE_TEXT[toneOf(row.overall)])}><CountPct value={row.overall} /></td>
                <td className="w-9 pr-4 text-right"><ChevronRight className="size-4 text-text-muted" aria-hidden="true" /></td>
              </tr>
            ))}
          </tbody>
        </table>
        </TabSlide>
      )}
    </section>
  );
});
OverviewRanking.displayName = 'OverviewRanking';
