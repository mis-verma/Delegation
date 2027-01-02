import { useCallback, useMemo } from 'react';
import { BarChart3, Building2, Store, Trophy } from 'lucide-react';
import type { Role } from '../../../api/auth';
import { PageHeader } from '../../../components';
import { useAssignableUsersQuery } from '../../tickets/hook';
import { useAuth } from '../../../context/AuthContext';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { exportTitle } from '../../../lib/exportTable';
import { MODULE_LABEL } from '../../../lib/scoreLabels';
import { ScoreReportMenu } from '../../scores/ScoreReportMenu';
import { previousWindow } from '../analytics/bi/biTimeUtils';
import { useAnalyticsWindow, useStepOut } from '../analytics/useAnalyticsWindow';
import { useOverviewScoreWindow } from '../analytics/useOverviewScores';
import { BiApprovals } from './BiApprovals';
import { BiKpis } from './BiKpis';
import { BiOutcomes } from './BiOutcomes';
import { BiPeople } from './BiPeople';
import { BiPersonFocus } from './BiPersonFocus';
import { BiRankCard } from './BiRankCard';
import { BiScopeBar, type BiFilterKey } from './BiScopeBar';
import { BiTrendCard } from './BiTrendCard';
import { parseModule, personOptions, rankRows, withWork, type BiModule } from './biDashboardData';
import { useScoreReport } from './useScoreReport';
import {
  useApprovalTat,
  useFocusExplorer,
  useLeaveStats,
  useScopedExplorer,
  useScopedTrend,
  useStoreExplorer,
  type BiScope,
  type TeamView,
} from './useBiDashboard';

/** Department heads see their own department only; the server pins every figure to it. */
const PINNED_ROLES: ReadonlySet<Role> = new Set(['MANAGER', 'SENIOR']);

const retry = (query: { refetch: () => unknown }) => () => void query.refetch();
const failed = (query: { isError: boolean; data?: unknown }) => query.isError && !query.data;

export const BiDashboardPage = () => {
  const { user } = useAuth();
  const pinned = !!user && PINNED_ROLES.has(user.role);
  const teamView: TeamView = pinned ? 'person' : 'department';

  const { params, patch, range, windowFrom, windowTo, handleRange } = useAnalyticsWindow();
  const stepOut = useStepOut();
  const win = useOverviewScoreWindow(windowFrom, windowTo);
  const prior = useMemo(() => (win ? previousWindow(win.from, win.to) : null), [win]);

  const storeId = pinned ? '' : params.get('store') ?? '';
  const departmentId = pinned ? '' : params.get('dept') ?? '';
  const personId = params.get('person') ?? '';
  const module = parseModule(params.get('module'));
  const scope = useMemo<BiScope>(() => ({ storeId, departmentId, personId }), [storeId, departmentId, personId]);

  const { data: stores } = useStoresQuery(!pinned);
  const { data: departments } = useDepartmentsQuery();
  const storeOptions = useMemo(() => (stores ?? []).map((s) => ({ value: s.id, label: s.name })), [stores]);
  const departmentOptions = useMemo(
    () => (departments ?? []).filter((d) => !storeId || d.storeId === storeId).map((d) => ({ value: d.id, label: d.name })),
    [departments, storeId],
  );

  // Every department sits in one store, so stores only rank when nothing narrower is picked.
  const showStores = !pinned && !storeId && !departmentId && !personId;
  const showDepartments = !pinned && !departmentId && !personId;

  const byDepartment = useScopedExplorer(win, scope, 'department', showDepartments);
  const byStore = useStoreExplorer(win, showStores);
  const byPerson = useScopedExplorer(win, scope, 'person');
  const focus = useFocusExplorer(win, scope, teamView);
  const priorFocus = useFocusExplorer(prior, scope, teamView);
  const trend = useScopedTrend(win, scope, teamView);
  const approvals = useApprovalTat(win, scope);
  const leave = useLeaveStats(win, scope);

  const total = focus.data?.total;
  const departmentRows = useMemo(() => rankRows(byDepartment.data?.rows ?? [], undefined, module), [byDepartment.data, module]);
  const storeRows = useMemo(() => rankRows(byStore.data?.rows ?? [], undefined, module), [byStore.data, module]);
  // One department needs no label on every person; a head whose department others report to sees who is from where.
  const people = useMemo(() => {
    const rows = byPerson.data?.rows ?? [];
    const several = new Set(rows.map((r) => r.departmentName).filter(Boolean)).size > 1;
    return rankRows(rows, (r) => (several && r.departmentName) || undefined, module);
  }, [byPerson.data, module]);
  const { data: assignable } = useAssignableUsersQuery();
  const pickablePeople = useMemo(() => personOptions(byPerson.data?.rows, new Map(assignable?.map((u) => [u.id, u.occupation]))), [byPerson.data, assignable]);

  const storeName = storeOptions.find((o) => o.value === storeId)?.label;
  const shownDepartmentId = pinned ? user?.departmentId : departmentId;
  const departmentName = (departments ?? []).find((d) => d.id === shownDepartmentId)?.name;
  const scopeLabel = [storeName, departmentName].filter(Boolean).join(' · ') || undefined;

  const departmentHint = storeName ? `Departments inside ${storeName}. Pick one to filter the page` : 'Pick a department to filter the page';

  const personRow = byPerson.data?.rows.find((r) => r.id === personId);
  const personName = focus.data?.parent?.name ?? personRow?.name ?? 'This person';
  const personPlace = people.findIndex((r) => r.id === personId);

  const reportLists = [...(showStores ? [byStore] : []), ...(showDepartments ? [byDepartment] : []), ...(personId ? [] : [byPerson])];
  const getReport = useScoreReport({ win, scope, module, total, lists: reportLists.map((q) => q.data) });
  const reportReady = !!total && !focus.updating && reportLists.every((q) => !q.updating && !q.isPending);

  const onFilter = useCallback((next: Partial<Record<BiFilterKey, string | null>>) => patch(next), [patch]);
  const onClear = useCallback(() => patch({ store: null, dept: null, person: null, module: null }), [patch]);
  const onModule = useCallback((m: BiModule) => patch({ module: m === 'all' ? null : m }), [patch]);
  const pickStore = useCallback((id: string) => patch({ store: id, dept: null, person: null }, { step: true }), [patch]);
  const pickDepartment = useCallback((id: string) => patch({ dept: id, person: null }, { step: true }), [patch]);
  const pickPerson = useCallback((id: string) => (id === personId ? stepOut({ person: null }) : patch({ person: id }, { step: true })), [patch, stepOut, personId]);
  const backToEveryone = useCallback(() => stepOut({ person: null }), [stepOut]);

  return (
    // The cards follow the width this page really has, which the open or closed side menu changes.
    <div className="@container flex flex-col gap-4 pt-2.5 sm:gap-6">
      <PageHeader
        icon={BarChart3}
        title={pinned ? 'Team BI' : 'BI dashboard'}
        subtitle={scopeLabel ?? (pinned ? 'Your department, every module' : 'Every module, every store')}
      />
      <BiScopeBar
        pinned={pinned}
        stores={storeOptions}
        departments={departmentOptions}
        people={pickablePeople}
        peopleLoading={byPerson.isPending}
        storeId={storeId}
        departmentId={departmentId}
        personId={personId}
        module={module}
        range={range}
        onFilter={onFilter}
        onClear={onClear}
        onRange={handleRange}
        actions={win && (
          <ScoreReportMenu
            iconOnly
            disabled={!reportReady}
            aria-label="Export or email this report"
            filename="bi-dashboard"
            title={exportTitle({
              what: `Score report, ${personId ? personName : scopeLabel ?? 'whole organisation'}`,
              from: win.from,
              to: win.to,
              period: win.label,
              filters: { Module: module === 'all' ? null : MODULE_LABEL[module] },
            })}
            getReport={getReport}
            scope={{ ...scope, ownDepartmentId: pinned ? user?.departmentId ?? undefined : undefined }}
            email={{ from: win.from, to: win.to, periodLabel: win.label, module: module === 'all' ? undefined : module }}
            className="size-11 rounded-lg"
          />
        )}
      />
      {personId && (
        <BiPersonFocus
          name={personName}
          departmentName={personRow?.departmentName || undefined}
          score={total?.overall}
          place={personPlace >= 0 ? personPlace + 1 : undefined}
          ranked={people.length}
          onBack={backToEveryone}
        />
      )}
      <BiKpis
        current={total}
        previous={priorFocus.data?.total}
        module={module}
        onModule={onModule}
        loading={focus.isPending}
        updating={focus.updating}
        error={failed(focus)}
        onRetry={retry(focus)}
      />
      <div className="grid gap-4 sm:gap-6 @5xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <BiTrendCard trend={trend.data} module={module} loading={trend.isPending} updating={trend.updating} error={failed(trend)} onRetry={retry(trend)} />
        <BiOutcomes total={total} module={module} loading={focus.isPending} updating={focus.updating} error={failed(focus)} onRetry={retry(focus)} />
      </div>
      {(showDepartments || showStores) && (
        <div className={showDepartments && showStores ? 'grid gap-4 sm:gap-6 @6xl:grid-cols-2' : 'grid'}>
          {showDepartments && (
            <BiRankCard
              icon={Building2}
              title="Departments"
              hint={departmentHint}
              noun="departments"
              rows={departmentRows}
              onPick={pickDepartment}
              loading={byDepartment.isPending}
              updating={byDepartment.updating}
              error={failed(byDepartment)}
              onRetry={retry(byDepartment)}
            />
          )}
          {showStores && (
            <BiRankCard
              icon={Store}
              title="Stores"
              hint="Pick a store to filter the page"
              noun="stores"
              rows={storeRows}
              onPick={pickStore}
              loading={byStore.isPending}
              updating={byStore.updating}
              error={failed(byStore)}
              onRetry={retry(byStore)}
            />
          )}
        </div>
      )}
      {!personId && (
        <div className="grid gap-4 sm:gap-6 @4xl:grid-cols-2">
          <BiApprovals data={approvals.data} loading={approvals.isPending} error={failed(approvals)} onRetry={retry(approvals)} />
          <BiPeople
            leave={leave.data}
            peopleWithWork={byPerson.data ? withWork(byPerson.data.rows, module) : undefined}
            departmentsWithWork={byDepartment.data && showDepartments ? withWork(byDepartment.data.rows, module) : undefined}
            scopeLabel={scopeLabel}
            loading={leave.isPending}
            error={failed(leave)}
            onRetry={retry(leave)}
          />
        </div>
      )}
      <BiRankCard
        icon={Trophy}
        title="People"
        hint={scopeLabel ? `${scopeLabel}: pick someone to see just their work` : 'Pick someone to see just their work'}
        noun="people"
        rows={people}
        pickedId={personId || undefined}
        onPick={pickPerson}
        loading={byPerson.isPending}
        updating={byPerson.updating}
        error={failed(byPerson)}
        onRetry={retry(byPerson)}
      />
    </div>
  );
};
