import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, ChevronRight, Globe2, SearchX, User, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, PANEL_CLASS, Skeleton, SlidingTabs, type SlidingTabOption } from '../../components';
import { Button } from '../../components';
import { useAuth } from '../../context/AuthContext';
import type { ExplorerRow, ExplorerView } from '../../api/scores';
import { exportTitle } from '../../lib/exportTable';
import { MODULE_LABEL } from '../../lib/scoreLabels';
import { useDepartmentsQuery, useStoresQuery } from '../tickets/hook';
import { useAnalyticsRefresh } from '../admin/analytics/useAnalyticsQueries';
import { useSearchPatch } from '../admin/analytics/useAnalyticsWindow';
import { previousWindow } from '../admin/analytics/bi/biTimeUtils';
import { deltaOf } from '../admin/analytics/bi/biMetrics';
import { asDelta } from '../../lib/percent';
import { CARD_PAD } from './controlStyles';
import { HintPopover } from './HowCalculated';
import { ScoreReportMenu } from './ScoreReportMenu';
import { ScoreRowDialog } from './ScoreRowDialog';
import { ScoresToolbar } from './ScoresToolbar';
import { ScoresTable } from './ScoresTable';
import { ScoresFillMatrix } from './ScoresFillMatrix';
import { DepartmentStanding } from './DepartmentStanding';
import { ScoresLeadersStrip } from './ScoresLeadersStrip';
import { ScoresTotalCard, ScoresTotalSkeleton, type ScoresWho } from './ScoresTotalCard';
import { ScoresTrendCard } from './ScoresTrendCard';
import {
  RECURRENCE_OPTIONS, VIEW_LABEL, asTrailItem, modulesForFilter, parseModule, parseRecurrence, parseTrail, parseView,
  periodOf, rankById, serializeTrail, sharingLine, sortRows, viewsFor, type SortKey,
} from './scoresDisplay';
import { useScoreExplorer } from './useScoreExplorer';
import { useScoreWindow } from './useScoreWindow';

const VIEW_SHORT: Partial<Record<ExplorerView, string>> = { department: 'Depts', checklist: 'Lists' };
type ShowAs = 'list' | 'matrix';
const SHOW_AS: readonly SlidingTabOption<ShowAs>[] = [{ value: 'list', label: 'List' }, { value: 'matrix', label: 'Day by day' }];

const PersonDetailSection = lazy(() => import('./PersonDetailSection').then((m) => ({ default: m.PersonDetailSection })));

export const ScoresPage = () => {
  const { user } = useAuth();
  const orgWide = user?.role === 'ADMIN' || user?.role === 'PC' || user?.role === 'OWNER';
  const [params] = useSearchParams();
  const patch = useSearchPatch();
  const win = useScoreWindow();
  const { updatedAt, isRefreshing, refresh } = useAnalyticsRefresh();
  const setWindow = useCallback((from: string, to: string) => patch({ from, to, range: null, zf: null, zt: null }), [patch]);

  const trail = useMemo(() => parseTrail(params.get('trail')), [params]);
  const parent = trail[trail.length - 1] ?? null;
  const allowedViews = viewsFor(parent?.kind ?? null, orgWide);
  const defaultView: ExplorerView = orgWide ? 'department' : 'person';
  const requestedView = parseView(params.get('view'));
  const view: ExplorerView = requestedView && allowedViews.includes(requestedView) ? requestedView : allowedViews.includes(defaultView) ? defaultView : allowedViews[0];

  const storeId = orgWide ? params.get('store') ?? '' : '';
  const departmentId = orgWide ? params.get('dept') ?? '' : '';
  const module = parseModule(params.get('module'));
  const recurrence = module && module !== 'checklist' ? 'all' : parseRecurrence(params.get('rec'));
  const filtered = !!storeId || !!departmentId || !!module || recurrence !== 'all';

  const viewOptions = allowedViews.map((v) => ({ value: v, label: VIEW_LABEL[v], shortLabel: VIEW_SHORT[v] }));
  const canMatrix = view === 'checklist' && parent?.kind !== 'person';
  const matrix = canMatrix && params.get('matrix') === '1';

  const ancestorStore = trail.find((t) => t.kind === 'store');
  const query = useScoreExplorer({
    from: win.from,
    to: win.to,
    view,
    storeId: storeId || ancestorStore?.id || undefined,
    departmentId: view === 'store' || parent?.kind === 'person' ? undefined : departmentId || undefined,
    module,
    recurrence,
    parentId: parent?.id,
  });
  const data = query.data;

  // A trend arrow next to the headline score: the same period, one span earlier. Only the total is used.
  const prevWindow = useMemo(() => previousWindow(win.from, win.to), [win.from, win.to]);
  const prevQuery = useScoreExplorer({
    from: prevWindow.from,
    to: prevWindow.to,
    view,
    storeId: storeId || ancestorStore?.id || undefined,
    departmentId: view === 'store' || parent?.kind === 'person' ? undefined : departmentId || undefined,
    module,
    recurrence,
    parentId: parent?.id,
  });
  const overallDelta = asDelta(deltaOf(data?.total.overall ?? null, prevQuery.data?.total.overall ?? null), '%');

  // The totals can switch to the viewer's own work. That needs the person view, fetched only when asked.
  const who: ScoresWho = params.get('who') === 'mine' ? 'mine' : 'overall';
  const mineQuery = useScoreExplorer({ from: win.from, to: win.to, view: 'person', module, recurrence }, who === 'mine');
  const mineData = mineQuery.data?.view === 'person' ? mineQuery.data : undefined;
  // Undefined while loading; null when the viewer has no row of their own (or it failed), which shows the empty state.
  const mineRow = mineData ? mineData.rows.find((r) => r.id === user?.id) ?? null : mineQuery.isError ? null : undefined;
  const whoOptions: readonly SlidingTabOption<ScoresWho>[] = [
    { value: 'overall', label: orgWide ? 'Overall' : 'My team', icon: orgWide ? Globe2 : Users },
    { value: 'mine', label: 'My own', icon: User },
  ];

  const { data: stores } = useStoresQuery(orgWide);
  const { data: departments } = useDepartmentsQuery(orgWide);
  const storeOptions = useMemo(() => (stores ?? []).map((s) => ({ value: s.id, label: s.name })), [stores]);
  const departmentOptions = useMemo(() => (departments ?? []).map((d) => ({ value: d.id, label: d.name })), [departments]);

  const [sortKey, setSortKey] = useState<SortKey>('overall');
  const [ascending, setAscending] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const shownView = data?.view ?? view;
  const modules = useMemo(() => (shownView === 'checklist' ? (['checklist'] as const) : modulesForFilter(module)), [shownView, module]);
  const ranks = useMemo(() => rankById(data?.rows ?? []), [data]);
  const sorted = useMemo(() => sortRows(data?.rows ?? [], sortKey, ascending), [data, sortKey, ascending]);
  const visibleRows = useMemo(() => {
    if (shownView === 'module') return sorted.filter((r) => r.totalDue > 0);
    return data?.unassigned && shownView === 'person' ? [...sorted, data.unassigned] : sorted;
  }, [sorted, data, shownView]);
  // By module, a module with nothing due is one line under the table, and its empty columns go too.
  const idleModuleNames = shownView === 'module' ? sorted.filter((r) => r.totalDue === 0).map((r) => r.name.toLowerCase()) : [];
  const tableModules = useMemo(
    () => (shownView === 'module' ? modules.filter((m) => visibleRows.some((r) => r[m].due > 0)) : modules),
    [shownView, modules, visibleRows],
  );
  const report = useMemo(
    () => data && { total: data.total, modules, sections: [{ view: shownView, rows: visibleRows, total: data.total }] },
    [data, modules, shownView, visibleRows],
  );
  const openRow = visibleRows.find((r) => `${r.kind}:${r.id}` === openKey) ?? null;

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setAscending((v) => !v);
    // Scores and counts open with the best on top; names open from A.
    else { setSortKey(key); setAscending(key === 'name'); }
  };

  const setTrail = useCallback((next: typeof trail, nextView?: ExplorerView) => {
    patch({ trail: serializeTrail(next), view: nextView ?? null, matrix: null });
    setOpenKey(null);
  }, [patch]);
  const drill = useCallback((row: ExplorerRow, nextView: ExplorerView) => {
    const item = asTrailItem(row);
    if (!item) return;
    setTrail([...trail, item], nextView);
  }, [setTrail, trail]);
  const goToCrumb = (index: number) => setTrail(trail.slice(0, index + 1), view);
  const goBack = () => setTrail(trail.slice(0, -1), view);

  const changeFilters = (next: { store?: string; dept?: string; module?: string; rec?: string }) => {
    patch({
      ...(next.store !== undefined ? { store: next.store || null } : {}),
      ...(next.dept !== undefined ? { dept: next.dept || null } : {}),
      ...(next.module !== undefined ? { module: next.module || null } : {}),
      ...(next.rec !== undefined ? { rec: next.rec === 'all' ? null : next.rec } : {}),
    });
  };
  const clearFilters = () => patch({ store: null, dept: null, module: null, rec: null });

  const rootLabel = orgWide ? 'Org' : 'Department';
  const nameOfTrail = (item: (typeof trail)[number], isLast: boolean) =>
    item.name || (item.kind === 'department' ? departmentOptions.find((o) => o.value === item.id)?.label : undefined) || (isLast ? data?.parent?.name : undefined) || '...';
  const parentName = parent ? nameOfTrail(parent, true) : '';
  const crumbs = [{ id: 'root', name: rootLabel }, ...trail.map((t, i) => ({ id: t.id, name: nameOfTrail(t, i === trail.length - 1) }))];
  const storeName = storeOptions.find((o) => o.value === storeId)?.label;
  const departmentName = departmentOptions.find((o) => o.value === departmentId)?.label;
  const recurrenceLabel = RECURRENCE_OPTIONS.find((o) => o.value === recurrence)?.label;
  const totalTitle = parent ? parentName : orgWide || data?.scope.allDepartments ? 'Whole organisation' : 'Your department';
  const homeDepartmentId = data?.scope.departmentLocked ? data.scope.departmentId : undefined;
  const sharing = data ? sharingLine(shownView, data.sharing) : null;
  const subjectParent = parent ? { kind: parent.kind, id: parent.id } : data?.scope.departmentLocked && data.scope.departmentId ? { kind: 'department' as const, id: data.scope.departmentId } : { kind: 'org' as const };
  const itemWindow = useMemo(() => ({ from: win.from, to: win.to, period: periodOf(win.from, win.to, win.today) }), [win.from, win.to, win.today]);

  const matrixStoreId = storeId || ancestorStore?.id || '';
  const matrixDepartmentId = departmentId || (parent?.kind === 'department' ? parent.id : '');

  // The bar-chart trend follows the same scope as the totals above, but a drill into one person
  // narrows straight to their checklists, as the explorer's own "module" view has no matrix equivalent.
  const trendView: Exclude<ExplorerView, 'module'> = parent?.kind === 'person' ? 'checklist' : defaultView;
  const trendScope = parent?.kind === 'person'
    ? { storeId: undefined, departmentId: undefined, parentId: parent.id }
    : {
      storeId: storeId || ancestorStore?.id || undefined,
      departmentId: view === 'store' ? undefined : departmentId || undefined,
      parentId: parent?.id,
    };

  const exportMeta = exportTitle({
    what: `Scores by ${VIEW_LABEL[shownView].toLowerCase()}${parent ? `, ${parentName}` : ''}`,
    from: win.from,
    to: win.to,
    period: win.label,
    filters: { Store: storeName, Department: departmentName, Module: module ? MODULE_LABEL[module] : null, 'Checklist kind': recurrence !== 'all' ? recurrenceLabel : null },
  });

  const exportAction = matrix ? null : (
    <ScoreReportMenu
      disabled={visibleRows.length === 0 || query.updating}
      aria-label={`Export the scores by ${VIEW_LABEL[shownView].toLowerCase()}`}
      filename={`scores-${shownView}`}
      title={exportMeta}
      getReport={() => report}
      scope={{ storeId: matrixStoreId, departmentId: matrixDepartmentId, personId: parent?.kind === 'person' ? parent.id : undefined, ownDepartmentId: homeDepartmentId }}
      email={{ from: win.from, to: win.to, periodLabel: win.label, module, recurrence }}
      className="h-11 rounded-xl"
    />
  );

  return (
    <div className="flex w-full flex-col gap-3">
      <h1 className="sr-only">Scores</h1>

      <ScoresToolbar
        from={win.from}
        to={win.to}
        today={win.today}
        label={win.label}
        range={win.range}
        onWindow={setWindow}
        onRange={win.handleRange}
        stores={orgWide && parent?.kind !== 'store' ? storeOptions : undefined}
        departments={orgWide && !data?.scope.departmentLocked && view !== 'store' && !parent ? departmentOptions : undefined}
        storeId={storeId}
        departmentId={departmentId}
        module={module}
        recurrence={recurrence}
        onChange={changeFilters}
        onClear={clearFilters}
        note={data?.scope.departmentLocked ? (data.scope.allDepartments ? 'Every department is shown so you can compare. Your own opens up to its people.' : 'You see your own department: its work, and the people on its record.') : undefined}
        updatedAt={updatedAt}
        isRefreshing={isRefreshing}
        onRefresh={() => void refresh()}
        actions={exportAction}
      />

      {trail.length > 0 && (
        // The current name already heads the totals card, so the path lists only where you came from.
        <nav aria-label="Where you are" className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="ghost" size="sm" onClick={goBack} aria-label={`Back to ${crumbs[crumbs.length - 2].name}`} className="pointer-coarse:min-w-11">
            <ArrowLeft size={16} aria-hidden="true" />
            {crumbs.length === 2 && <span>{crumbs[0].name}</span>}
          </Button>
          {crumbs.length > 2 && crumbs.slice(0, -1).map((item, i) => (
            <span key={`${item.id}-${i}`} className="inline-flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-4 shrink-0 text-text-light" aria-hidden="true" />}
              <button type="button" onClick={() => goToCrumb(i - 1)} className="min-h-9 pointer-coarse:min-h-11 rounded-md px-1 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 ease-out hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40">
                {item.name}
              </button>
            </span>
          ))}
        </nav>
      )}

      {data ? (
        <ScoresTotalCard
          total={who === 'mine' ? mineRow : data.total}
          modules={modulesForFilter(module)}
          title={who === 'mine' ? 'Your score' : totalTitle}
          capped={data.window.capped}
          notes={data.notes}
          who={who}
          whoOptions={whoOptions}
          onWho={(next) => patch({ who: next === 'mine' ? 'mine' : null })}
          overallDelta={who === 'mine' ? null : overallDelta}
        />
      ) : !query.isError && <ScoresTotalSkeleton />}

      {query.isError && !data ? (
        <InlineError message="Could not load the scores." onRetry={() => void query.refetch()} />
      ) : !data ? (
        <div className={cn(PANEL_CLASS, 'flex flex-col gap-3', CARD_PAD)} role="status" aria-label="Loading the scores">
          <Skeleton className="h-11 w-full rounded-lg" />
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
      ) : (
        <>
          {!matrix && (
            <ScoresTrendCard
              from={win.from}
              to={win.to}
              view={trendView}
              module={module}
              storeId={trendScope.storeId}
              departmentId={trendScope.departmentId}
              parentId={trendScope.parentId}
            />
          )}

          <section aria-label={`By ${VIEW_LABEL[shownView].toLowerCase()}`} aria-busy={query.updating} className={cn(PANEL_CLASS, 'flex flex-col gap-4', CARD_PAD)}>
            {/* These tabs change only the list under them, so they sit on it rather than with the page's filters. */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SlidingTabs label="List by" value={view} options={viewOptions} onChange={(v) => patch({ view: v, matrix: null })} size="sm" fill="phone" className="sm:w-fit max-sm:[&_button]:px-1 max-[360px]:[&_button]:flex-auto max-[360px]:[&_button]:px-0" />
              {canMatrix && <SlidingTabs label="Show as" value={matrix ? 'matrix' : 'list'} options={SHOW_AS} onChange={(v) => patch({ matrix: v === 'matrix' ? '1' : null })} size="sm" fill="phone" className="sm:w-fit" />}
            </div>

            {data.scope.allDepartments && homeDepartmentId && shownView === 'department' && !matrix && (
              <DepartmentStanding rows={data.rows} ranks={ranks} homeId={homeDepartmentId} total={data.total} modules={modulesForFilter(module)} />
            )}

            {/* Admin/Owner have no single "home" department to compare against, unlike a department head -
                show the org-wide leader/laggard story instead of nothing. */}
            {data.scope.allDepartments && !homeDepartmentId && shownView === 'department' && !matrix && (
              <ScoresLeadersStrip rows={data.rows} onDrill={drill} />
            )}

            {sharing && !matrix && (
              <div className="hidden items-start gap-1.5 sm:flex">
                <p className="t-meta text-text-secondary">{sharing}</p>
                <HintPopover label="Why the rows can add up to more than the total">
                  <p className="t-card font-display font-bold text-text">Why rows can add up to more</p>
                  <p>A checklist run can have several people on it, or sit across departments. The total counts each run once. A person is scored on every run assigned to them, and a department on every run filed under it, so those rows can add up to more than the total.</p>
                </HintPopover>
              </div>
            )}

            {matrix ? (
              <ScoresFillMatrix
                from={win.from}
                to={win.to}
                today={win.today}
                windowLabel={win.label}
                storeId={matrixStoreId || undefined}
                departmentId={matrixDepartmentId || undefined}
                storeName={storeOptions.find((o) => o.value === matrixStoreId)?.label}
                departmentName={departmentOptions.find((o) => o.value === matrixDepartmentId)?.label}
                filtered={!!storeId || !!departmentId}
                onClearFilters={clearFilters}
              />
            ) : visibleRows.length === 0 ? (
              <EmptyState
                size="compact"
                icon={SearchX}
                title="Nothing was due in this period"
                description={filtered ? 'Try another period, or clear the filters.' : 'Try another period.'}
                action={filtered ? { label: 'Clear filters', onClick: clearFilters } : undefined}
              />
            ) : (
              <ScoresTable
                view={shownView}
                rows={visibleRows}
                ranks={ranks}
                modules={tableModules}
                sortKey={sortKey}
                ascending={ascending}
                onSort={sortBy}
                onOpen={(r) => setOpenKey(`${r.kind}:${r.id}`)}
                onDrill={drill}
                scope={data.scope}
                caption={`Scores by ${VIEW_LABEL[shownView].toLowerCase()}, ${win.label}`}
              />
            )}
            {!matrix && visibleRows.length > 0 && idleModuleNames.length > 0 && (
              <p className="t-meta text-text-muted">Nothing due in {idleModuleNames.join(', ')} this period.</p>
            )}
          </section>

          {parent?.kind === 'person' && (
            <Suspense fallback={<Skeleton className="h-40 rounded-2xl" />}>
              <PersonDetailSection personId={parent.id} personName={parentName} departmentFromTrail={trail.find((t) => t.kind === 'department')?.id} total={data.total} from={win.from} to={win.to} windowLabel={win.label} />
            </Suspense>
          )}

          {user?.role === 'ADMIN' && (
            <p className="t-meta text-text-muted">
              Numbers don&apos;t add up?{' '}
              <Link viewTransition to={`/admin/data-check?from=${win.from}&to=${win.to}`} className="font-display font-semibold text-text underline-offset-2 hover:underline relative pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1.5 pointer-coarse:after:-inset-y-3.5">Open data check</Link>
            </p>
          )}
        </>
      )}

      <ScoreRowDialog
        row={openRow}
        modules={openRow?.kind === 'checklist' ? ['checklist'] : modules}
        windowLabel={win.label}
        window={itemWindow}
        orgWide={orgWide}
        parentSubject={subjectParent}
        scope={data?.scope}
        onClose={() => setOpenKey(null)}
        onDrill={drill}
      />
    </div>
  );
};
