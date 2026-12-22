import { SectionExport } from './ExportRegistry';
import { memo, useId, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ArrowRight, Building2, CircleCheck, Store, Trophy, type LucideIcon } from 'lucide-react';
import { Button, IconChip, InlineError, PANEL_CLASS, Skeleton } from '../../../components';
import { cn } from '@/lib/utils';
import { ScoreRing } from './bi/ScoreRing';
import { exportPct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { useOverviewScoreWindow } from './useOverviewScores';
import { scorecardRowHref } from '../../dashboard/scoreDrill';
import { CARD_PAD } from '../../scores/controlStyles';
import { HowCalculated } from '../../scores/HowCalculated';
import { SectionHeader } from '../../scores/SectionHeader';
import { SCORE_LABEL } from '../../../lib/scoreLabels';
import { UpdatingNote } from './UpdatingNote';
import { MIN_RANK_VOLUME, NEEDS_ATTENTION_BELOW, rankRows, useOwnerRankings, type RankedRow } from './useOwnerRankings';
import { formatPercent } from './analyticsDisplay';

interface PerformanceLeadersCardProps {
  from?: string;
  to?: string;
  onViewFull: () => void;
  compact?: boolean;
}

type LeaderTone = 'success' | 'danger';

interface LeaderEntryProps {
  icon: typeof Trophy;
  tone: LeaderTone;
  label: string;
  row: RankedRow | null;
  emptyText: string;
  hrefFor: (id: string) => string;
}

const TONE_TEXT = { success: 'text-vivid-green-text', danger: 'text-vivid-red-text' } as const;
const RING = { success: 'var(--color-vivid-green)', danger: 'var(--color-vivid-red)' } as const;

/** One leader as a plain row: the ring carries the colour, a small coloured word says why it is here, no box around it. */
const LeaderEntry = memo(({ icon: Icon, tone, label, row, emptyText, hrefFor }: LeaderEntryProps) => {
  const value = row?.overall ?? null;
  const tag = (
    <span className={cn('inline-flex items-center gap-1 t-meta font-display font-semibold', TONE_TEXT[tone])}>
      <Icon size={14} strokeWidth={2.5} aria-hidden="true" />
      {label}
    </span>
  );
  if (!row) {
    return (
      <div className="flex min-w-0 flex-col gap-0.5 py-2">
        {tag}
        <span className="t-meta font-medium text-text-muted">{emptyText}</span>
      </div>
    );
  }
  return (
    <Link
      viewTransition
      to={hrefFor(row.id)}
      className="-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors duration-150 ease-out motion-reduce:transition-none pointer-fine:hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-primary-500/50"
    >
      <ScoreRing value={value} size={60} stroke={7} label={row.name} color={RING[tone]} />
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        {tag}
        <span className="block line-clamp-2 t-card font-display font-bold leading-snug text-text">{row.name}</span>
        <span className="block t-meta font-medium text-text-muted tabular-nums">{row.volume} items counted</span>
      </span>
    </Link>
  );
});

interface DimensionColumnProps {
  icon: typeof Building2;
  title: string;
  rows: RankedRow[];
  untagged: RankedRow[];
  noun: string;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  hrefFor: (id: string) => string;
  className?: string;
}

type LeaderLayout = 'failed' | 'loading' | 'single' | 'preview' | 'unranked' | 'tooFew' | 'pair';

interface LayoutFacts {
  isError: boolean;
  isPending: boolean;
  single: boolean;
  noLeaders: boolean;
  hasEligible: boolean;
  hasPreview: boolean;
}

const LAYOUT_RULES: [LeaderLayout, (f: LayoutFacts) => boolean][] = [
  ['failed', (f) => f.isError],
  ['loading', (f) => f.isPending],
  ['single', (f) => f.single],
  ['preview', (f) => f.noLeaders && !f.hasEligible && f.hasPreview],
  ['unranked', (f) => f.noLeaders && !f.hasEligible],
  ['tooFew', (f) => f.noLeaders],
];

const TONE_ICON: Record<LeaderTone, LucideIcon> = { success: Trophy, danger: AlertTriangle };

const DimensionColumn = ({ icon: Icon, title, rows, untagged, noun, isPending, isError, onRetry, hrefFor, className = '' }: DimensionColumnProps) => {
  const headingId = useId();
  const { top, low, hasEligible, preview } = useMemo(() => {
    const { sorted, topId, lowId } = rankRows(rows);
    return {
      preview: rows.filter((r) => r.overall != null).sort((a, b) => (a.overall as number) - (b.overall as number) || a.name.localeCompare(b.name)).slice(0, 3),
      top: sorted.find((r) => r.id === topId) ?? null,
      low: sorted.find((r) => r.id === lowId) ?? null,
      hasEligible: rows.some((r) => r.overall != null && r.volume >= MIN_RANK_VOLUME),
    };
  }, [rows]);

  const single = (top && low && top.id === low.id) || (!top && low) ? (top ?? low) : null;
  const singleTone: LeaderTone = (single?.overall ?? 100) < NEEDS_ATTENTION_BELOW ? 'danger' : 'success';
  const noLeaders = !top && !low;
  const layout = LAYOUT_RULES.find(([, applies]) => applies({ isError, isPending, single: single !== null, noLeaders, hasEligible, hasPreview: preview.length > 0 }))?.[0] ?? 'pair';
  const unrankedText =
    untagged.length > 0 && untagged[0].volume > 0
      ? `${untagged[0].volume} items this period are not linked to any ${noun}, so there is nothing to compare. Link people and checklists to a ${noun} to see them here.`
      : 'Nothing was due in this period';

  const content: Record<Exclude<LeaderLayout, 'failed' | 'loading'>, () => ReactNode> = {
    single: () => (
      <div className="@min-[34rem]/dim:col-span-2">
        <LeaderEntry icon={TONE_ICON[singleTone]} tone={singleTone} label="Only one ranked" row={single} emptyText="" hrefFor={hrefFor} />
      </div>
    ),
    preview: () => (
      <div className="flex flex-col gap-2 @min-[34rem]/dim:col-span-2">
        <p className="t-meta text-text-muted">{`Not ranked yet. Each has fewer than ${MIN_RANK_VOLUME} items in this period. Lowest first.`}</p>
        <ul className="flex flex-col divide-y divide-border/60">
          {preview.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <Link viewTransition to={hrefFor(r.id)} className="flex min-h-11 min-w-0 items-center t-card font-display font-semibold text-text outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:min-h-8"><span className="truncate">{r.name}</span></Link>
              <span className="flex shrink-0 items-center gap-2">
                <IconChip icon={false} label={`${r.volume} items`} labelClassName="tabular-nums" />
                <span className="t-card font-display font-bold tabular-nums text-text">{formatPercent(r.overall)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    ),
    unranked: () => <p className="py-2 t-meta text-text-muted @min-[34rem]/dim:col-span-2">{unrankedText}</p>,
    tooFew: () => (
      <p className="py-2 t-meta text-text-muted @min-[34rem]/dim:col-span-2">
        {hasEligible ? `Needs at least two ${noun}s to compare. None is below ${NEEDS_ATTENTION_BELOW}%.` : 'Not enough data to compare yet.'}
      </p>
    ),
    pair: () => (
      <>
        <LeaderEntry icon={Trophy} tone="success" label="Top" row={top} emptyText="Needs at least two to compare" hrefFor={hrefFor} />
        {low || !hasEligible ? (
          <LeaderEntry
            icon={AlertTriangle}
            tone="danger"
            label="Needs attention"
            row={low}
            emptyText="Not enough data yet"
            hrefFor={hrefFor}
          />
        ) : (
          <LeaderEntry icon={CircleCheck} tone="success" label="All clear" row={null} emptyText={`None below ${NEEDS_ATTENTION_BELOW}%`} hrefFor={hrefFor} />
        )}
      </>
    ),
  };

  return (
    // The column is its own container: its two cards sit side by side only when the column is wide, so a half-width column
    // stacks them instead of squeezing a ring, a badge and a name into 180px.
    <div role="group" aria-labelledby={headingId} className={`@container/dim flex min-w-0 flex-col gap-2 @2xl:flex-1 ${className}`}>
      <div className="flex items-center gap-1.5">
        <Icon size={16} className="text-text-muted" aria-hidden="true" />
        <h3 id={headingId} className="t-card font-display font-semibold text-text-secondary">{title}</h3>
      </div>
      {layout === 'failed' && <InlineError message="Could not load this ranking." onRetry={onRetry} />}
      {layout === 'loading' && (
        <div className="grid grid-cols-1 gap-3 @min-[34rem]/dim:grid-cols-2" role="status" aria-label="Loading the ranking">
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
        </div>
      )}
      {layout !== 'failed' && layout !== 'loading' && <div className="grid grid-cols-1 content-start gap-x-4 gap-y-1 @min-[34rem]/dim:grid-cols-2">{content[layout]()}</div>}
    </div>
  );
};

export const PerformanceLeadersCard = ({ from, to, onViewFull, compact = false }: PerformanceLeadersCardProps) => {
  const headingId = useId();
  const scoreWindow = useOverviewScoreWindow(from, to);
  const dayFrom = scoreWindow?.from;
  const dayTo = scoreWindow?.to;
  const {
    departmentRows, storeRows, departmentUntagged, storeUntagged, departmentsPending, storesPending, departmentsError, storesError,
    retryDepartments, retryStores, updating,
  } = useOwnerRankings(from, to);

  const exportRows = (): TableRows => {
    const out: TableRows[number][] = [['Group', 'Position', 'Name', SCORE_LABEL.overall, 'Tickets closed %', 'Delegations done %', 'Checklists done %', 'Items']];
    for (const [group, rows] of [['Departments', departmentRows], ['Stores', storeRows]] as const) {
      const { sorted, topId, lowId } = rankRows(rows);
      for (const [position, id] of [['Top', topId], ['Needs attention', lowId]] as const) {
        const r = sorted.find((x) => x.id === id);
        if (!r) continue;
        const departments = group === 'Departments';
        out.push([group, position, r.name, exportPct(r.overall), exportPct(r.ticketCompletion), departments ? exportPct(r.secondaryRate) : null, exportPct(departments ? r.checklistRate : r.secondaryRate), r.volume]);
      }
    }
    return out;
  };

  return (
    <section aria-labelledby={headingId} className={`${PANEL_CLASS} @container flex h-full flex-col gap-4 ${CARD_PAD}`}>
      <SectionHeader
        id={headingId}
        title={compact ? 'Stores and departments' : 'How stores and departments are doing'}
        hint={compact ? undefined : <HowCalculated figure="overall" />}
        description={compact ? undefined : `The best and the weakest, across tickets, delegations and checklists. Ranked once ${MIN_RANK_VOLUME} items are due.`}
        actions={
          <>
            <UpdatingNote show={updating} />
            <Button type="button" variant="ghost" size="sm" onClick={onViewFull}>
              {compact ? 'Full ranking' : 'See full ranking'}
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
            <SectionExport
              disabled={departmentsPending || storesPending}
              aria-label="Export the top and lowest stores and departments"
              filename="overview-leaders"
              sheetName="Leaders"
              title={exportTitle({ what: 'Overview, how stores and departments are doing', from, to })}
              getRows={exportRows}
            />
          </>
        }
      />

      {/* Departments and Stores sit together at the top, split by a line, instead of spreading out to fill the leaderboard's height. */}
      <div className="flex flex-col gap-4 divide-y divide-border/60 @2xl:flex-row @2xl:gap-6 @2xl:divide-x @2xl:divide-y-0">
        <DimensionColumn
          icon={Building2}
          title="Departments"
          rows={departmentRows}
          untagged={departmentUntagged}
          noun="department"
          isPending={departmentsPending}
          isError={departmentsError}
          onRetry={retryDepartments}
          hrefFor={(id) => scorecardRowHref('department', id, dayFrom ?? '', dayTo ?? '')}
        />
        <DimensionColumn
          icon={Store}
          title="Stores"
          rows={storeRows}
          untagged={storeUntagged}
          noun="store"
          isPending={storesPending}
          isError={storesError}
          onRetry={retryStores}
          hrefFor={(id) => scorecardRowHref('store', id, dayFrom ?? '', dayTo ?? '')}
          className="pt-4 @2xl:pl-6 @2xl:pt-0"
        />
      </div>
    </section>
  );
};
