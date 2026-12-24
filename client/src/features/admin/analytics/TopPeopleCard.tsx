import { useId, useMemo } from 'react';
import { Link } from 'react-router';
import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, PANEL_CLASS, Skeleton } from '../../../components';
import { UNASSIGNED_ROW_ID } from '../../../api/scores';
import { exportPct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { getInitials } from '../../../lib/getInitials';
import { formatPctFixed } from '../../../lib/percent';
import { SCORE_LABEL } from '../../../lib/scoreLabels';
import { DashCardHeader, DashCardLink } from '../../dashboard/DashCardHeader';
import { scorecardRowHref } from '../../dashboard/scoreDrill';
import { MIN_RANK_VOLUME, moduleOverall, overallOf, totalDue } from '../../dashboard/scoreMetrics';
import { TONE_TEXT, toneOf } from '../../dashboard/scoreTone';
import { explorerRowToReportRow } from '../../scores/explorerAdapters';
import { useScoreExplorer } from '../../scores/useScoreExplorer';
import { SectionExport } from './ExportRegistry';
import type { OverviewScoreWindow } from './useOverviewScores';

const SHOWN = 8;

/** The people with the best scores, beside the lowest departments. Someone with only a few items due is ranked after the rest. */
export const TopPeopleCard = ({ scoreWindow: { from, to } }: { scoreWindow: OverviewScoreWindow }) => {
  const headingId = useId();
  const query = useScoreExplorer({ from, to, view: 'person' });

  const rows = useMemo(() => {
    const scored = (query.data?.rows ?? []).flatMap((raw) => {
      const p = explorerRowToReportRow(raw);
      const due = totalDue(p);
      const score = overallOf(p);
      if (p.left || p.id === UNASSIGNED_ROW_ID || due <= 0 || score === null) return [];
      return [{ id: p.id, name: p.name, score, due, checklist: moduleOverall(p, 'checklist'), ticket: moduleOverall(p, 'ticket'), delegation: moduleOverall(p, 'delegation') }];
    }).sort((a, b) => b.score - a.score || b.due - a.due || a.name.localeCompare(b.name));
    const enough = scored.filter((r) => r.due >= MIN_RANK_VOLUME);
    return (enough.length > 0 ? enough : scored).slice(0, SHOWN);
  }, [query.data]);

  const exportRows = (): TableRows => [
    ['Rank', 'Person', SCORE_LABEL.overall, 'Checklist score', 'Ticket score', 'Delegation score', SCORE_LABEL.due],
    ...rows.map((r, i) => [i + 1, r.name, exportPct(r.score), exportPct(r.checklist), exportPct(r.ticket), exportPct(r.delegation), r.due]),
  ];

  return (
    <section aria-labelledby={headingId} className={cn(PANEL_CLASS, 'flex min-w-0 flex-col overflow-hidden')}>
      <DashCardHeader
        id={headingId}
        title="Top people"
        action={<DashCardLink to={`/admin/scores?${new URLSearchParams({ view: 'person', from, to }).toString()}`} label="Open every person's score">All people</DashCardLink>}
      />
      <SectionExport
        disabled={rows.length === 0}
        aria-label="Export the top people"
        filename="overview-leaderboard"
        sheetName="Top people"
        title={exportTitle({ what: 'Overview, top people', from, to })}
        getRows={exportRows}
      />
      {query.isError && !query.data ? (
        <div className="px-4 pb-4"><InlineError message="Couldn't load the top people." onRetry={() => void query.refetch()} /></div>
      ) : !query.data ? (
        <div className="flex flex-col gap-2 px-4 pb-4" role="status" aria-label="Loading the top people">
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 rounded-xl" />)}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 pb-4"><EmptyState size="compact" icon={Trophy} title="Nothing was due" description="People show here once their work comes due." /></div>
      ) : (
        <ol className="flex flex-col divide-y divide-border/60 border-t border-border/60">
          {rows.map((row, i) => (
            <li key={row.id}>
              <Link
                to={scorecardRowHref('person', row.id, from, to)}
                viewTransition
                aria-label={`Rank ${i + 1}, ${row.name}, ${formatPctFixed(row.score)}, ${row.due} due. Open their score`}
                className="flex min-h-13 items-center gap-3 px-4 py-2 sm:px-5 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 active:bg-surface-hover"
              >
                <span aria-hidden="true" className="w-4 shrink-0 text-center t-meta font-display font-semibold tabular-nums text-text-muted">{i + 1}</span>
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-500/10 t-meta font-display font-semibold text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">{getInitials(row.name)}</span>
                <span className="min-w-0 flex-1 line-clamp-2 t-card font-display font-semibold leading-snug text-text">{row.name}</span>
                <span className="shrink-0 t-meta font-medium tabular-nums text-text-muted">{row.due} due</span>
                <span className={cn('w-14 shrink-0 text-right t-card font-display font-bold tabular-nums', TONE_TEXT[toneOf(row.score)])}>{formatPctFixed(row.score)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
