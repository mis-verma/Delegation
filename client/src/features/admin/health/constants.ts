import { CheckCircle2, CircleDashed, TriangleAlert, XCircle, type LucideIcon } from 'lucide-react';
import type { HealthJob, HealthJobStatus, HealthLevel, SystemHealth } from '../../../api/systemHealth';

export type ChipLevel = HealthLevel | 'idle';

export const LEVEL_CHIP: Record<ChipLevel, { tone: string; icon: LucideIcon; label: string }> = {
  ok: { tone: 'bg-success-strong', icon: CheckCircle2, label: 'Healthy' },
  warn: { tone: 'bg-gold-deep', icon: TriangleAlert, label: 'Needs a look' },
  down: { tone: 'bg-alert', icon: XCircle, label: 'Down' },
  idle: { tone: 'bg-solid-muted', icon: CircleDashed, label: 'Waiting' },
};

export const LEVEL_TILE: Record<HealthLevel, string> = {
  ok: 'bg-success-strong',
  warn: 'bg-alert',
  down: 'bg-alert',
};

export const JOB_STATUS: Record<HealthJobStatus, { level: ChipLevel; label: string }> = {
  ok: { level: 'ok', label: 'Running' },
  late: { level: 'warn', label: 'Late' },
  failing: { level: 'down', label: 'Failing' },
  waiting: { level: 'idle', label: 'Not run yet' },
};

export const OVERALL: Record<SystemHealth['overall'], { tone: 'success' | 'warning' | 'danger'; icon: LucideIcon; title: (attention: number) => string }> = {
  healthy: { tone: 'success', icon: CheckCircle2, title: () => 'Everything is running fine' },
  attention: { tone: 'warning', icon: TriangleAlert, title: (n) => `${n} ${n === 1 ? 'thing needs' : 'things need'} a look` },
  down: { tone: 'danger', icon: XCircle, title: () => 'The system is down' },
};

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

const AGO_STEPS: { below: number; text: (s: number) => string }[] = [
  { below: MINUTE, text: () => 'Just now' },
  { below: HOUR, text: (s) => `${Math.floor(s / MINUTE)} min ago` },
  { below: DAY, text: (s) => `${Math.floor(s / HOUR)} h ago` },
  { below: Infinity, text: (s) => `${Math.floor(s / DAY)} d ago` },
];

export const timeAgo = (iso: string | null) => {
  if (!iso) return 'Never';
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return AGO_STEPS.find((step) => seconds < step.below)!.text(seconds);
};

export const uptime = (seconds: number) => {
  const d = Math.floor(seconds / DAY);
  const h = Math.floor((seconds % DAY) / HOUR);
  const m = Math.floor((seconds % HOUR) / MINUTE);
  return [d > 0 && `${d}d ${h}h`, h > 0 && `${h}h ${m}m`, `${m}m`].find(Boolean) as string;
};

export const formatMs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

export const formatMb = (mb: number) => (mb < 1024 ? `${mb} MB` : `${(mb / 1024).toFixed(1)} GB`);

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export const jobTitle = (name: string) => name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

export const jobLastRun = (job: HealthJob) =>
  job.status === 'waiting'
    ? 'Has not run since the server started'
    : [`Last run ${timeAgo(job.lastRunAt)}`, job.lastDurationMs != null && `took ${formatMs(job.lastDurationMs)}`].filter(Boolean).join(', ');

export const photoSyncText = (health: SystemHealth) => {
  if (!health.backups.offsite) return 'Photos and uploaded files are not copied anywhere off this server.';
  if (!health.photoSync.lastRunAt) return 'Photos have not been copied to S3 yet. The first copy runs tonight.';
  return `Photos: ${health.photoSync.syncedFiles.toLocaleString('en-IN')} files copied to S3, last run ${timeAgo(health.photoSync.lastRunAt)}.`;
};
