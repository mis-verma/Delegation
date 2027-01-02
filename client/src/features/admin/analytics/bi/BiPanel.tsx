import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Maximize2, Minimize2, SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ExplorerRow, ExplorerView, MatrixParams } from '../../../../api/scores';
import { AppliedFilters, Button, Combobox, EmptyState, ExportMenu, InlineError, PANEL_CLASS, Skeleton, SlidingTabs, Switch, type AppliedFilter } from '../../../../components';
import { SelectDropdown } from '../../../../components/dropdown';
import { exportTitle } from '../../../../lib/exportTable';
import { FilterPanel, FilterSection } from '../../../attention/FilterPanel';
import { LazyWhenVisible } from '../../../dashboard/LazyWhenVisible';
import { TOOLBAR_ICON_BUTTON } from '../../../scores/controlStyles';
import { scoreReport } from '../../../scores/scoreExport';
import { VIEW_LABEL, serializeTrail, sharingLine } from '../../../scores/scoresDisplay';
import { scoreExplorerQuery, type useScoreExplorer } from '../../../scores/useScoreExplorer';
import { windowLabel } from '../../../scores/useScoreWindow';
import { BarRows } from './BarRows';
import { BI_MEASURES, BI_MODULES, detailFromRow, measureLabel, moduleTitle, rowValue, sortBiRows } from './biMetrics';
import { BiDetailDialog, type BiDetail } from './BiDetailDialog';
import { biLevelParams } from './biParams';
import { BiTime } from './BiTime';
import { effectivePeriod, periodAllowed, previousWindow, type BiPeriodChoice } from './biTimeUtils';
import { RingGrid } from './RingGrid';
import type { BiChart, BiPrefsApi, BiTopN } from './useBiPrefs';
import type { BiRoute } from './useBiRoute';
import { useCloseOnBack } from '../../../../lib/useCloseOnBack';

const TOP_OPTIONS: readonly { value: `${BiTopN}`; label: string }[] = [
  { value: '5', label: 'First 5' },
  { value: '10', label: 'First 10' },
  { value: '0', label: 'All' },
];

const CHART_OPTIONS: readonly { value: BiChart; label: string }[] = [
  { value: 'heat', label: 'Day grid' },
  { value: 'columns', label: 'Columns' },
  { value: 'bars', label: 'Bars' },
  { value: 'rings', label: 'Rings' },
];

const ORDER_OPTIONS = [
  { value: 'low', label: 'Lowest first' },
  { value: 'high', label: 'Highest first' },
] as const;

const VIEW_SHORT: Partial<Record<ExplorerView, string>> = { department: 'Depts', checklist: 'Lists' };

interface BiPanelProps {
  route: BiRoute;
  prefs: BiPrefsApi;
  query: ReturnType<typeof useScoreExplorer>;
  win: { from: string; to: string; label: string };
  orgWide: boolean;
  storeOptions: { value: string; label: string }[];
  departmentOptions: { value: string; label: string }[];
  previous?: ReadonlyMap<string, number | null>;
  zoomed: boolean;
  onZoom: (bucket: { from: string; to: string }) => void;
  onResetZoom: () => void;
}

export const BiPanel = ({ route, prefs, query, win, orgWide, storeOptions, departmentOptions, previous, zoomed, onZoom, onResetZoom }: BiPanelProps) => {
  const { module, view, allowedViews, trail, parent, storeId, departmentId, ancestorStoreId, setModule, setView, setFilters, clearFilters, drill, goToCrumb, goBack, goRoot } = route;
  const headingId = useId();
  const fullButtonId = `${headingId}-full`;
  const queryClient = useQueryClient();
  const [full, setFull] = useState(false);
  useCloseOnBack(full, () => setFull(false), { enabled: true, staysOpen: true });
  const data = query.data;
  const measure = module === 'all' ? 'score' : prefs.measure;
  const shownView: ExplorerView = data?.view ?? view;
  const chart = prefs.chart;
  const ranked = chart === 'bars' || chart === 'rings';

  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.getElementById(fullButtonId)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [full, fullButtonId]);

  const [detail, setDetail] = useState<BiDetail | null>(null);
  const openRow = (row: ExplorerRow) => setDetail({ row: detailFromRow(row), bucketIndex: null });

  const sorted = useMemo(() => {
    if (!data) return [];
    const base = shownView === 'person' && data.unassigned ? [...data.rows, data.unassigned] : data.rows;
    return sortBiRows(base, module, measure, prefs.lowestFirst);
  }, [data, shownView, module, measure, prefs.lowestFirst]);

  const scored = useMemo(() => sorted.filter((r) => rowValue(r, module, measure) !== null), [sorted, module, measure]);
  const idleCount = sorted.length - scored.length;
  const visible = prefs.topN === 0 ? scored : scored.slice(0, prefs.topN);
  const hiddenCount = scored.length - visible.length;

  const prefetch = (row: ExplorerRow, nextView: ExplorerView) => {
    if (row.kind !== 'department' && row.kind !== 'store' && row.kind !== 'person') return;
    void queryClient.prefetchQuery(scoreExplorerQuery(biLevelParams(
      win,
      { storeId, departmentId },
      { view: nextView, parent: { id: row.id, kind: row.kind }, ancestorStoreId: row.kind === 'store' ? row.id : ancestorStoreId },
    )));
  };

  const period = effectivePeriod(prefs.period, win.from, win.to);
  const matrixParams: MatrixParams | null = useMemo(() => {
    if (!data) return null;
    const level = biLevelParams(win, { storeId, departmentId }, { view: shownView, parent: parent ? { id: parent.id, kind: parent.kind } : null, ancestorStoreId });
    return {
      from: win.from,
      to: win.to,
      view: level.view === 'module' ? 'department' : level.view,
      period,
      storeId: level.storeId,
      departmentId: level.departmentId,
      parentId: level.parentId,
      rank: { module, measure, order: prefs.lowestFirst ? 'asc' : 'desc' },
    };
  }, [data, win, storeId, departmentId, shownView, parent, ancestorStoreId, period, module, measure, prefs.lowestFirst]);

  const showStoreFilter = orgWide && parent?.kind !== 'store' && storeOptions.length > 0;
  const showDepartmentFilter = orgWide && !data?.scope.departmentLocked && shownView !== 'store' && !parent && departmentOptions.length > 0;

  const scoresHref = `/admin/scores?${new URLSearchParams({
    from: win.from,
    to: win.to,
    view: shownView,
    ...(serializeTrail(trail) ? { trail: serializeTrail(trail) as string } : {}),
    ...(module !== 'all' ? { module } : {}),
    ...(storeId ? { store: storeId } : {}),
    ...(departmentId ? { dept: departmentId } : {}),
  }).toString()}`;

  const exportModules = module === 'all' ? BI_MODULES : [module];
  const crumbs = [{ name: orgWide ? 'Organisation' : 'Department' }, ...trail.map((t) => ({ name: t.name }))];
  const title = `${VIEW_LABEL[shownView]}${parent ? ` in ${parent.name}` : ''}`;
  const sharing = data ? sharingLine(shownView, data.sharing) : null;
  const totalLabel = parent?.name ?? (orgWide ? 'Whole organisation' : 'Your department');
  const priorWindow = prefs.compare && ranked ? previousWindow(win.from, win.to) : null;

  const periodOptions: { value: BiPeriodChoice; label: string; disabled?: boolean; hint?: string }[] = [
    { value: 'auto', label: 'Auto' },
    { value: 'day', label: 'Day', disabled: !periodAllowed('day', win.from, win.to), hint: 'Pick 31 days or fewer to see day by day.' },
    { value: 'week', label: 'Week', disabled: !periodAllowed('week', win.from, win.to), hint: 'Pick about 5 months or fewer to see week by week.' },
    { value: 'month', label: 'Month' },
  ];

  const nameOf = (options: { value: string; label: string }[], id: string) => options.find((o) => o.value === id)?.label;
  const applied: AppliedFilter[] = [];
  if (zoomed) applied.push({ key: 'zoom', label: `Only ${win.label}`, onRemove: onResetZoom });
  if (module !== 'all') applied.push({ key: 'module', label: `${moduleTitle(module)}${measure === 'score' ? '' : `, ${measureLabel(measure, module).toLowerCase()}`}`, onRemove: () => setModule('all') });
  if (storeId) applied.push({ key: 'store', label: nameOf(storeOptions, storeId) ?? 'One store', onRemove: () => setFilters({ store: '' }) });
  if (departmentId) applied.push({ key: 'dept', label: nameOf(departmentOptions, departmentId) ?? 'One department', onRemove: () => setFilters({ dept: '' }) });
  const filterCount = applied.length - (zoomed ? 1 : 0);

  const listBody = query.isError && !data ? (
    <InlineError message="Could not load the scores." onRetry={() => void query.refetch()} />
  ) : !data ? (
    <div className="flex flex-col gap-2" role="status" aria-label="Loading the scores">
      {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
    </div>
  ) : scored.length === 0 ? (
    <EmptyState
      icon={SearchX}
      title="Nothing was due here"
      description={`No ${moduleTitle(module).toLowerCase()} fell due in ${win.label}. Pick another module or a wider period.`}
      action={filterCount > 0 ? { label: 'Clear filters', onClick: clearFilters } : undefined}
    />
  ) : (
    <div className={cn('flex flex-col gap-2', query.updating && 'opacity-70 transition-opacity')} aria-busy={query.updating}>
      {chart === 'rings' ? (
        <RingGrid rows={visible} module={module} measure={measure} onOpen={openRow} onIntent={prefetch} previous={previous} />
      ) : (
        <BarRows rows={visible} module={module} measure={measure} onOpen={openRow} onIntent={prefetch} previous={previous} />
      )}
      {hiddenCount > 0 && ranked && (
        <p className="flex flex-wrap items-center gap-x-1.5 t-meta font-medium text-text-muted">
          <span>Showing {visible.length} of {scored.length}.</span>
          <Link
            to={scoresHref}
            viewTransition
            className="inline-flex min-h-11 items-center gap-1 rounded-md font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:text-primary-800 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:min-h-8 dark:text-primary-300 dark:hover:text-primary-200"
          >
            Open Scores for the full list
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </p>
      )}
      {priorWindow && (
        <p className="t-meta font-medium text-text-muted">Arrows and the small marker compare with {windowLabel(priorWindow.from, priorWindow.to)}.</p>
      )}
      {idleCount > 0 && (
        <p className="t-meta font-medium text-text-muted">
          {idleCount} {idleCount === 1 ? 'row has' : 'rows have'} nothing due for {moduleTitle(module).toLowerCase()} and {idleCount === 1 ? 'is' : 'are'} left out.
        </p>
      )}
      {sharing && <p className="t-meta font-medium text-text-muted">{sharing}</p>}
    </div>
  );

  const timeView = (kind: BiChart) => (
    <BiTime
      chart={kind}
      params={matrixParams}
      module={module}
      measure={measure}
      lowestFirst={prefs.lowestFirst}
      totalLabel={totalLabel}
      onZoom={onZoom}
      onOpen={(row, bucketIndex) => setDetail({ row, bucketIndex })}
    />
  );

  const body = chart === 'heat' ? (
    timeView('heat')
  ) : chart === 'columns' ? (
    <div className="flex flex-col gap-4">
      {timeView('columns')}
      <section aria-label={`By ${VIEW_LABEL[shownView].toLowerCase()}`} className="flex flex-col gap-3 border-t border-border/60 pt-3">
        <h3 className="t-card font-display font-bold text-text">{title}</h3>
        {listBody}
      </section>
    </div>
  ) : (
    <div className="flex flex-col gap-4">
      {listBody}
      <LazyWhenVisible minHeight="16rem">{timeView(chart)}</LazyWhenVisible>
    </div>
  );

  return (
    <section
      aria-labelledby={headingId}
      role={full ? 'dialog' : undefined}
      aria-modal={full ? true : undefined}
      className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden', full && 'fixed inset-0 z-50 overflow-y-auto rounded-none border-0')}
    >
      <h2 id={headingId} className="sr-only">{title}</h2>
      <div className="flex flex-col gap-3 p-4">
        {/* The tabs change only this chart, so they sit on it. Everything else about it is behind one button. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {allowedViews.length > 1 ? (
            <SlidingTabs
              label="Group by"
              value={shownView}
              options={allowedViews.map((v) => ({ value: v, label: VIEW_LABEL[v], shortLabel: VIEW_SHORT[v] }))}
              onChange={setView}
              size="sm"
              fill="phone"
              className="w-full sm:w-fit max-sm:[&_button]:px-1"
            />
          ) : (
            <p className="t-section font-display font-bold text-text">{title}</p>
          )}
          <div className="flex shrink-0 items-center gap-2 max-sm:w-full max-sm:justify-end">
            <FilterPanel label="Filters" count={filterCount} onReset={clearFilters}>
              <FilterSection title="Chart">
                <SelectDropdown aria-label="Chart" value={chart} onChange={prefs.setChart} options={CHART_OPTIONS.map((o) => ({ ...o }))} />
              </FilterSection>
              {showStoreFilter && (
                <FilterSection title="Store">
                  <Combobox id="overview-store" label="Store" value={storeId} onChange={(v) => setFilters({ store: v })} options={storeOptions} emptyOptionLabel="All stores" placeholder="All stores" />
                </FilterSection>
              )}
              {showDepartmentFilter && (
                <FilterSection title="Department">
                  <Combobox id="overview-department" label="Department" value={departmentId} onChange={(v) => setFilters({ dept: v })} options={departmentOptions} emptyOptionLabel="All departments" placeholder="All departments" />
                </FilterSection>
              )}
              {module !== 'all' && (
                <FilterSection title="Figure">
                  <SelectDropdown aria-label="Figure" value={prefs.measure} onChange={prefs.setMeasure} options={BI_MEASURES.map((m) => ({ value: m, label: measureLabel(m, module) }))} />
                </FilterSection>
              )}
              <FilterSection title="Time step">
                <SelectDropdown aria-label="Time step" value={prefs.period} onChange={prefs.setPeriod} options={periodOptions} />
              </FilterSection>
              <FilterSection title="Order">
                <SelectDropdown aria-label="Order" value={prefs.lowestFirst ? 'low' : 'high'} onChange={(v) => prefs.setLowestFirst(v === 'low')} options={ORDER_OPTIONS.map((o) => ({ ...o }))} />
              </FilterSection>
              {ranked && (
                <FilterSection title="How many">
                  <SelectDropdown aria-label="How many to show" value={`${prefs.topN}`} onChange={(v) => prefs.setTopN(Number(v) as BiTopN)} options={TOP_OPTIONS.map((o) => ({ ...o }))} />
                </FilterSection>
              )}
              {ranked && (
                <div className="flex min-h-11 items-center justify-between gap-3">
                  <span aria-hidden="true" className="t-meta font-display font-semibold text-text-secondary">Compare with the period before</span>
                  <Switch checked={prefs.compare} onChange={prefs.setCompare} aria-label="Compare with the period before" />
                </div>
              )}
            </FilterPanel>
            <ExportMenu
              iconOnly
              disabled={sorted.length === 0 || query.updating}
              aria-label={`Export ${title}`}
              filename={`overview-${shownView}`}
              title={exportTitle({ what: `Overview by ${VIEW_LABEL[shownView].toLowerCase()}${parent ? `, ${parent.name}` : ''}`, from: win.from, to: win.to, period: win.label, filters: { Module: module === 'all' ? null : moduleTitle(module) } })}
              getRows={() => (data ? scoreReport({ total: data.total, modules: exportModules, sections: [{ view: shownView, rows: sorted, total: data.total }] }) : [])}
              className="size-11 rounded-xl"
            />
            <button
              id={fullButtonId}
              type="button"
              onClick={() => setFull((v) => !v)}
              aria-label={full ? 'Close the full screen view' : 'Open the full screen view'}
              title={full ? 'Close' : 'Full screen'}
              className={TOOLBAR_ICON_BUTTON}
            >
              {full ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <AppliedFilters items={applied} onClearAll={clearFilters} />

        {trail.length > 0 && (
          <nav aria-label="Where you are" className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={goBack} className="shrink-0 pointer-coarse:min-h-11" aria-label="Go up one level">
              <ArrowLeft size={16} aria-hidden="true" />
              Back
            </Button>
            <ol className="flex min-w-0 flex-wrap items-center gap-1">
              {crumbs.map((c, i) => {
                const last = i === crumbs.length - 1;
                return (
                  <li key={`${c.name}-${i}`} className="flex min-w-0 items-center gap-1">
                    {i > 0 && <ChevronRight className="size-4 text-text-muted" aria-hidden="true" />}
                    {last ? (
                      <span aria-current="page" className="t-meta font-display font-bold text-text">{c.name}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => (i === 0 ? goRoot() : goToCrumb(i - 1))}
                        className="min-h-8 rounded-md px-1.5 t-meta font-display font-semibold text-primary-700 outline-none cursor-pointer hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11 dark:text-primary-300"
                      >
                        {c.name}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {body}
        <BiDetailDialog
          detail={detail}
          win={win}
          matrixParams={matrixParams}
          onClose={() => setDetail(null)}
          onDrill={drill}
          onZoom={onZoom}
        />
      </div>
    </section>
  );
};
