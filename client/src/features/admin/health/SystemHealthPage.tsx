import { Link, useSearchParams } from 'react-router';
import { BellRing, CircleCheck, Database, HeartPulse, RefreshCw, TriangleAlert, Workflow } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, InlineError, NoticeBanner, PageHeader, PageTabPanel, PageTabs, Skeleton, StatTiles, type StatTileItem } from '../../../components';
import type { SystemHealth } from '../../../api/systemHealth';
import { BackgroundJobs, BiggestTables, CheckGrid, PeopleWithoutAlerts, RecentErrors } from './HealthParts';
import { healthChecks, type HealthCheck } from './healthChecks';
import { OVERALL, timeAgo } from './constants';
import { useSystemHealthQuery } from './hook';

const TABS = [
  { value: 'checks', label: 'Checks', icon: HeartPulse },
  { value: 'alerts', label: 'Phone alerts', short: 'Alerts', icon: BellRing },
  { value: 'jobs', label: 'Background jobs', short: 'Jobs', icon: Workflow },
  { value: 'storage', label: 'Storage', icon: Database },
  { value: 'errors', label: 'Errors', icon: TriangleAlert },
] as const;

type TabValue = (typeof TABS)[number]['value'];

const tilesFor = (health: SystemHealth | undefined, checks: readonly HealthCheck[], open: (tab: TabValue) => void): StatTileItem[] => {
  const healthy = checks.filter((check) => check.level === 'ok').length;
  const jobs = health?.jobs ?? [];
  const stopped = jobs.filter((job) => job.status === 'late' || job.status === 'failing').length;
  const withoutAlerts = health?.alerts.withoutCount ?? 0;
  const errors = health?.errors.length ?? 0;
  return [
    { key: 'checks', label: 'Healthy checks', short: 'Healthy', icon: CircleCheck, tone: 'success', value: `${healthy}/${checks.length}`, alert: health?.overall === 'down', onSelect: () => open('checks') },
    { key: 'jobs', label: 'Jobs on time', short: 'Jobs', icon: Workflow, tone: 'primary', value: `${jobs.length - stopped}/${jobs.length}`, alert: stopped > 0, onSelect: () => open('jobs') },
    { key: 'alerts', label: 'People without alerts', short: 'No alerts', icon: BellRing, tone: 'gold', value: withoutAlerts, onSelect: () => open('alerts') },
    { key: 'errors', label: 'Server errors', short: 'Errors', icon: TriangleAlert, tone: errors > 0 ? 'danger' : 'quiet', value: errors, alert: errors > 0, note: 'since restart', onSelect: () => open('errors') },
  ];
};

const OverallBanner = ({ health, checkedAt, isChecking, onCheck }: { health: SystemHealth; checkedAt: number; isChecking: boolean; onCheck: () => void }) => {
  const overall = OVERALL[health.overall];
  return (
    <NoticeBanner tone={overall.tone} icon={overall.icon}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
          <p className="text-sm font-semibold">{overall.title(health.attention.length)}</p>
          {health.attention.map((item) => <p key={item}>{item}</p>)}
          <p className="text-text-muted">Checked {timeAgo(new Date(checkedAt).toISOString()).toLowerCase()}. Refreshes every 30 seconds.</p>
        </div>
        <Button variant="outline" size="sm" onClick={onCheck} disabled={isChecking} className="font-display pointer-coarse:h-11">
          <RefreshCw className={cn(isChecking && 'animate-spin motion-reduce:animate-none')} aria-hidden />
          Check now
        </Button>
      </div>
    </NoticeBanner>
  );
};

const PanelSkeleton = () => (
  <div aria-busy="true" className="flex flex-col gap-3">
    <Skeleton className="h-20 rounded-2xl" />
    <div className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
    </div>
  </div>
);

export const SystemHealthPage = () => {
  const { data: health, isPending, isError, isFetching, refetch, dataUpdatedAt } = useSystemHealthQuery();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: TabValue = TABS.find((t) => t.value === tabParam)?.value ?? 'checks';
  const setTab = (next: TabValue) => { if (next !== tab) setSearchParams(new URLSearchParams({ tab: next })); };
  const checks = health ? healthChecks(health) : [];

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader icon={HeartPulse} title="System health" />

      {isError && (
        <InlineError
          message="We couldn't reach the server to check. If this page won't load, the server itself may be down."
          onRetry={() => refetch()}
        />
      )}

      {(health || isPending) && <StatTiles items={tilesFor(health, checks, setTab)} label="System health" isLoading={!health} />}

      {isPending && <PanelSkeleton />}

      {health && (
        <PageTabs label="System health" tabs={TABS} value={tab} onChange={setTab}>
          <PageTabPanel value="checks" className="flex flex-col gap-3">
            <OverallBanner health={health} checkedAt={dataUpdatedAt} isChecking={isFetching} onCheck={() => { void refetch(); }} />
            <CheckGrid checks={checks} />
            <p className="t-meta text-text-muted">
              Scores that don&apos;t add up between pages?{' '}
              <Link viewTransition to="/admin/data-check" className="relative font-semibold text-text underline-offset-2 hover:underline pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1.5 pointer-coarse:after:-inset-y-3.5">Open data check</Link>
            </p>
          </PageTabPanel>
          <PageTabPanel value="alerts"><PeopleWithoutAlerts alerts={health.alerts} /></PageTabPanel>
          <PageTabPanel value="jobs"><BackgroundJobs jobs={health.jobs} /></PageTabPanel>
          <PageTabPanel value="storage"><BiggestTables tables={health.database.biggestTables} /></PageTabPanel>
          <PageTabPanel value="errors"><RecentErrors errors={health.errors} /></PageTabPanel>
        </PageTabs>
      )}
    </div>
  );
};
