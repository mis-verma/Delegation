import { BellRing, Database, Gauge, HardDrive, HardDriveDownload, Layers, Server, ShieldQuestion, TrendingUp, type LucideIcon } from 'lucide-react';
import type { HealthLevel, SystemHealth } from '../../../api/systemHealth';
import { formatMb, formatMs, photoSyncText, plural, timeAgo, uptime } from './constants';

export interface HealthCheck {
  key: string;
  icon: LucideIcon;
  title: string;
  level: HealthLevel;
  stat?: { value: string; label: string };
  notes: string[];
}

const serverCheck = ({ server }: SystemHealth): HealthCheck => ({
  key: 'server', icon: Server, title: 'Server', level: 'ok',
  stat: { value: uptime(server.uptimeSeconds), label: 'since last restart' },
  notes: [`${server.memoryMb} MB memory · Node ${server.nodeVersion.replace('v', '')} · ${server.environment}`],
});

const databaseCheck = ({ database }: SystemHealth): HealthCheck => {
  const base = { key: 'database', icon: Database, title: 'Database', level: database.level };
  if (database.level === 'down') return { ...base, notes: [database.error ?? 'Not responding.'] };
  return {
    ...base,
    stat: { value: `${database.latencyMs} ms`, label: 'to answer' },
    notes: [`MySQL ${database.version} · ${database.totalSizeMb} MB · ${database.migrations ?? '?'} updates applied`],
  };
};

const cacheCheck = ({ cache }: SystemHealth): HealthCheck => ({
  key: 'cache', icon: Layers, title: 'Cache', level: cache.level,
  notes: [cache.status === 'ok'
    ? 'Redis is connected. Repeated lookups are served from memory.'
    : 'Redis is not connected. Everything still works, but lookups hit the database each time.'],
});

const alertsCheck = ({ alerts }: SystemHealth): HealthCheck => {
  const base = { key: 'alerts', icon: BellRing, title: 'Phone alerts', level: alerts.level };
  if (!alerts.configured) return { ...base, notes: ['Not set up on the server yet, so nobody can turn them on. Add the web-push keys and restart.'] };
  return {
    ...base,
    stat: { value: `${alerts.withAlerts} of ${alerts.activeUsers}`, label: 'people have alerts on' },
    notes: [`${plural(alerts.devices, 'device', 'devices')} registered.`],
  };
};

const diskCheck = ({ disk }: SystemHealth): HealthCheck => {
  const base = { key: 'disk', icon: HardDriveDownload, title: 'Disk space' };
  if (!disk.known) return { ...base, level: 'warn', notes: ['The server did not report its disk space.'] };
  return {
    ...base,
    level: disk.level,
    stat: { value: `${disk.usedPercent}%`, label: `full, ${disk.freeGb} GB free of ${disk.totalGb} GB` },
    notes: [disk.uploads.measuring ? 'Measuring the uploads folder.' : `Uploads: ${formatMb(disk.uploads.sizeMb)} in ${disk.uploads.files.toLocaleString('en-IN')} files.`],
  };
};

const growthCheck = ({ growth }: SystemHealth): HealthCheck => {
  const base = { key: 'growth', icon: TrendingUp, title: 'Data growth', level: 'ok' as const };
  if (!growth.known) return { ...base, notes: ['Needs two nightly full backups at least a day apart to show growth.'] };
  return {
    ...base,
    stat: { value: `+${growth.rowsPerDay.toLocaleString('en-IN')}`, label: 'rows a day' },
    notes: [`${growth.totalRows.toLocaleString('en-IN')} rows now, measured over ${plural(growth.days, 'day', 'days')}.`],
  };
};

const responsesCheck = ({ responses }: SystemHealth): HealthCheck => {
  const base = { key: 'responses', icon: Gauge, title: 'Response time' };
  if (!responses.known) return { ...base, level: 'ok', notes: ['No traffic recorded in the last hour yet.'] };
  return {
    ...base,
    level: responses.level,
    stat: { value: `${responses.avgMs} ms`, label: 'average, last hour' },
    notes: [
      responses.p95Ms === null ? 'Some requests take over 3 seconds.' : `95% of requests answered in under ${formatMs(responses.p95Ms)}.`,
      `${responses.requests.toLocaleString('en-IN')} requests, ${responses.slow} slower than 1 s, ${plural(responses.serverErrors, 'server error', 'server errors')}.`,
    ],
  };
};

const approvalsCheck = ({ approvals }: SystemHealth): HealthCheck => ({
  key: 'approvals', icon: ShieldQuestion, title: 'Approval queue', level: approvals.level,
  stat: { value: `${approvals.pcCount}`, label: `waiting for PC${approvals.pcCount ? `, oldest ${approvals.pcOldestHours} h` : ''}` },
  notes: [`${approvals.headCount} waiting for a department head${approvals.headCount ? `, oldest ${approvals.headOldestHours} h` : ''}.`],
});

const backupsCheck = (health: SystemHealth): HealthCheck => {
  const { backups } = health;
  const base = { key: 'backups', icon: HardDrive, title: 'Data backups', level: backups.level };
  if (!backups.latestAt) return { ...base, notes: ['No backup found on the server. Run one before any large clean-up, and keep one with your hosting provider as well.'] };
  return {
    ...base,
    stat: { value: timeAgo(backups.latestAt), label: 'newest backup' },
    notes: [
      `${backups.count} saved on the server. ${backups.offsite ? 'A copy also goes to S3.' : 'No S3 copy is set up, so these only exist on this server.'}`,
      photoSyncText(health),
    ],
  };
};

const CHECKS = [serverCheck, databaseCheck, cacheCheck, alertsCheck, diskCheck, growthCheck, responsesCheck, approvalsCheck, backupsCheck];

/** Every check on the page, problems first. */
export const healthChecks = (health: SystemHealth): HealthCheck[] => {
  const checks = CHECKS.map((check) => check(health));
  return [...checks.filter((c) => c.level !== 'ok'), ...checks.filter((c) => c.level === 'ok')];
};
