import { CircleDashed, CircleOff, CornerUpLeft, Eye, Layers, Send, ShieldCheck, XCircle, type LucideIcon } from 'lucide-react';
import { isFinishedOnMarks } from '../../checklist/pointsScore';
import type { FilterPill } from '../../../components/filterPills';
import type { ChecklistSubmissionRow, SubmissionStatusFilter } from '../../../api/checklistReports';

/** A short code people can read out and search for; the full id stays in the link. */
export const shortSubmissionId = (id: string) => id.slice(-8).toUpperCase();

export type SubmissionTone = 'good' | 'info' | 'warn' | 'bad' | 'muted';
export type SubmissionStatus = { label: string; tone: SubmissionTone; icon: LucideIcon };

export type SubmissionStatusFields = Pick<ChecklistSubmissionRow, 'verificationStatus' | 'sentBackAt' | 'submittedAt' | 'answered' | 'scoringMode' | 'verifiedAt'>;

export const submissionStatusOf = (row: SubmissionStatusFields): SubmissionStatus => {
  if (isFinishedOnMarks(row)) return { label: 'Submitted', tone: 'good', icon: Send };
  switch (row.verificationStatus) {
    case 'APPROVED':
      return { label: 'Approved', tone: 'good', icon: ShieldCheck };
    case 'PENDING_APPROVAL':
      return { label: 'Waiting approval', tone: 'warn', icon: Eye };
    case 'REJECTED':
      return row.sentBackAt
        ? { label: 'Sent back', tone: 'bad', icon: CornerUpLeft }
        : row.submittedAt ? { label: 'Rejected', tone: 'bad', icon: XCircle } : { label: 'Missed', tone: 'bad', icon: CircleOff };
    default:
      return { label: row.answered > 0 ? 'In progress' : 'Not started', tone: 'muted', icon: CircleDashed };
  }
};

export const STATUS_PILLS: readonly FilterPill<SubmissionStatusFilter>[] = [
  { key: 'submitted', label: 'Submitted', icon: Send, tone: 'bg-priority-medium' },
  { key: 'approved', label: 'Approved', icon: ShieldCheck, tone: 'bg-success-strong' },
  { key: 'pending', label: 'Waiting approval', icon: Eye, tone: 'bg-status-verify' },
  { key: 'sent_back', label: 'Sent back', icon: CornerUpLeft, tone: 'bg-alert' },
  { key: 'not_submitted', label: 'Not submitted', icon: CircleDashed, tone: 'bg-solid-muted' },
  { key: 'all', label: 'Every run', icon: Layers, tone: 'bg-primary-700 dark:bg-primary-600' },
];
export const STATUS_FILTER_OPTIONS = STATUS_PILLS.map(({ key, label }) => ({ value: key, label }));

export const isStatusFilter = (value: string | null): value is SubmissionStatusFilter =>
  STATUS_FILTER_OPTIONS.some((o) => o.value === value);

const DATE_TIME = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const TIME = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

export const formatDateTime = (iso: string | null | undefined) => (iso ? DATE_TIME.format(new Date(iso)) : '-');
export const formatDay = (iso: string) => DAY.format(new Date(iso));
export const formatTime = (iso: string) => TIME.format(new Date(iso));

/** An inclusive date range picked by the user (both ends local days); a span shows both ends. */
export const formatPeriod = (start: string, end: string) => {
  const a = DAY.format(new Date(start));
  const b = DAY.format(new Date(end));
  return a === b ? a : `${a} to ${b}`;
};

/** Run days are stored as UTC midnights, so they read the same in every time zone. */
const RUN_DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const DAY_MS = 24 * 60 * 60 * 1000;

export const formatRunDay = (iso: string) => RUN_DAY.format(new Date(iso));

/** A run's period: the end is stored as the day after the last day, so a daily run shows one date. */
export const formatRunPeriod = (start: string, end: string) => {
  const first = new Date(start);
  const last = new Date(Math.max(first.getTime(), new Date(end).getTime() - DAY_MS));
  const a = RUN_DAY.format(first);
  const b = RUN_DAY.format(last);
  return a === b ? a : `${a} to ${b}`;
};

export { dayKey, keyToDate } from '../../../lib/dayKey';

export interface SubmissionResult {
  /** An audit scores marks; every other checklist scores right answers. */
  audit: boolean;
  pct: number | null;
  /** The count behind the percentage: "12 / 15 marks" or "3 / 4 right". */
  detail: string;
  /** The same count for a narrow column: "12 / 15" or "3 / 4", or "-" when nothing scores. */
  count: string;
}

/** What a submission scored: the audit score for an audit, compliance for the rest. */
export const submissionResult = (r: Pick<ChecklistSubmissionRow, 'scoringMode' | 'pointsEarned' | 'pointsMax' | 'pointsPct' | 'compliancePct' | 'compliant' | 'scored'>): SubmissionResult => {
  if (r.scoringMode === 'POINTS') {
    const max = r.pointsMax ?? 0;
    const earned = r.pointsEarned ?? 0;
    return { audit: true, pct: max ? r.pointsPct ?? null : null, detail: `${earned} / ${max} marks`, count: max ? `${earned} / ${max}` : '-' };
  }
  return { audit: false, pct: r.compliancePct, detail: `${r.compliant} / ${r.scored} right`, count: r.scored ? `${r.compliant} / ${r.scored}` : '-' };
};
