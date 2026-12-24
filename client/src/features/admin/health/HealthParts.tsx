import { memo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, EmptyState, IconChip, PANEL_CLASS, RoleChip } from '../../../components';
import type { Role } from '../../../api/auth';
import type { HealthJob, SystemHealth } from '../../../api/systemHealth';
import type { HealthCheck } from './healthChecks';
import { JOB_STATUS, LEVEL_CHIP, LEVEL_TILE, jobLastRun, jobTitle, plural, timeAgo, type ChipLevel } from './constants';

const MISSING_PREVIEW = 12;
const LIST_CLASS = cn(PANEL_CLASS, 'flex flex-col divide-y divide-border/60 overflow-hidden');

/** Plain green words while all is well, a solid badge only when something needs a person. */
const LevelMark = ({ level, label = LEVEL_CHIP[level].label }: { level: ChipLevel; label?: string }) => {
  const { icon: Icon, tone } = LEVEL_CHIP[level];
  if (level === 'warn' || level === 'down') return <IconChip icon={Icon} tone={tone} label={label} className="shrink-0" />;
  return (
    <span className={cn('flex shrink-0 items-center gap-1.5 t-meta font-display font-semibold', level === 'ok' ? 'text-success-strong dark:text-success' : 'text-text-muted')}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
};

const CheckCard = ({ check }: { check: HealthCheck }) => {
  const { icon: Icon, title, level, stat, notes } = check;
  return (
    <li className={cn(PANEL_CLASS, 'flex min-w-0 flex-col gap-2 p-3 sm:p-4')}>
      <div className="flex items-center gap-2">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-white', LEVEL_TILE[level])} aria-hidden="true">
          <Icon className="size-4" />
        </span>
        <h3 className="min-w-0 flex-1 t-card font-display font-bold text-text">{title}</h3>
        <LevelMark level={level} />
      </div>
      {stat && (
        <p className="flex flex-wrap items-baseline gap-x-1.5 t-meta text-text-secondary">
          <span className="t-stat font-display tabular-nums text-text">{stat.value}</span>
          {stat.label}
        </p>
      )}
      {notes.map((note) => <p key={note} className={cn('t-meta', level === 'down' ? 'text-danger' : 'text-text-muted')}>{note}</p>)}
    </li>
  );
};

export const CheckGrid = ({ checks }: { checks: readonly HealthCheck[] }) => (
  <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
    {checks.map((check) => <CheckCard key={check.key} check={check} />)}
  </ul>
);

export const PeopleWithoutAlerts = ({ alerts }: { alerts: SystemHealth['alerts'] }) => {
  const [showAll, setShowAll] = useState(false);
  const missing = alerts.withoutAlerts;
  if (!alerts.configured) return <p className="text-sm text-text-secondary">Phone alerts are not set up on the server yet, so nobody can turn them on.</p>;
  if (missing.length === 0) return <EmptyState icon={CheckCircle2} title="Everyone has alerts on" description="Nobody misses a reminder when the app is closed." />;
  const shown = showAll ? missing : missing.slice(0, MISSING_PREVIEW);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-secondary">
        Ask them to open KaryaOS, tap Turn on on the home page, and allow notifications. On iPhone, add it to the Home Screen first.
      </p>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((person) => (
          <li key={person.id} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border/60 bg-surface px-3 py-2">
            <span className="min-w-0 break-words text-sm font-semibold text-text">{person.name}</span>
            <RoleChip role={person.role as Role} />
          </li>
        ))}
      </ul>
      {missing.length > MISSING_PREVIEW && (
        <Button variant="outline" size="sm" className="self-start pointer-coarse:h-11" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${missing.length}`}
        </Button>
      )}
    </div>
  );
};

const JobRow = memo(({ job }: { job: HealthJob }) => {
  const status = JOB_STATUS[job.status];
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-semibold leading-snug text-text">{jobTitle(job.name)}</p>
        <p className="t-meta text-text-muted">
          {jobLastRun(job)}
          {job.failures > 0 && ` · ${job.failures} failed of ${job.runs}`}
        </p>
        {job.lastError && <p className="t-meta break-words text-danger">{job.lastError}</p>}
      </div>
      <LevelMark level={status.level} label={status.label} />
    </li>
  );
});
JobRow.displayName = 'JobRow';

export const BackgroundJobs = ({ jobs }: { jobs: readonly HealthJob[] }) =>
  jobs.length === 0
    ? <p className="text-sm text-text-secondary">No background jobs are registered on this server.</p>
    : <ul className={LIST_CLASS}>{jobs.map((job) => <JobRow key={job.name} job={job} />)}</ul>;

export const BiggestTables = ({ tables }: { tables: SystemHealth['database']['biggestTables'] }) => {
  if (tables.length === 0) return <p className="text-sm text-text-secondary">The database did not report its table sizes.</p>;
  const biggestMb = tables[0]?.sizeMb || 1;
  return (
    <ul className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3 sm:p-4')}>
      {tables.map((t) => (
        <li key={t.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 t-meta sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
          <span className="truncate font-semibold text-text" title={t.name}>{jobTitle(t.name.replace(/_/g, '-'))}</span>
          <span className="col-span-2 row-start-2 h-1.5 overflow-hidden rounded-full bg-surface-hover sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <span className="block h-full rounded-full bg-primary-500" style={{ width: `${Math.max(3, (t.sizeMb / biggestMb) * 100)}%` }} />
          </span>
          <span className="tabular-nums text-text-muted sm:w-44 sm:text-right">{t.sizeMb} MB · {plural(t.rows, 'row', 'rows')}</span>
        </li>
      ))}
    </ul>
  );
};

export const RecentErrors = ({ errors }: { errors: SystemHealth['errors'] }) => {
  if (errors.length === 0) return <EmptyState icon={CheckCircle2} title="No server errors" description="Nothing unexpected since the server last restarted." />;
  return (
    <ul className={LIST_CLASS}>
      {errors.map((e, i) => (
        <li key={`${e.at}-${i}`} className="flex flex-col gap-0.5 px-3 py-2.5 sm:px-4">
          <p className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 break-all text-sm font-semibold text-text">{e.method} {e.path}</span>
            <span className="shrink-0 t-meta text-text-muted">{timeAgo(e.at)}</span>
          </p>
          <p className="break-words t-meta text-danger">{e.message}</p>
        </li>
      ))}
    </ul>
  );
};
