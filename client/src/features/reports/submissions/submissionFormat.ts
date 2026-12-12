import { CheckCircle2, CircleDashed, CircleOff, Clock3, Undo2, XCircle, type LucideIcon } from 'lucide-react';
import type { ChecklistSubmissionRow, SubmissionStatusFilter } from '../../../api/checklistReports';

/** A short code people can read out and search for; the full id stays in the link. */
export const shortSubmissionId = (id: string) => id.slice(-8).toUpperCase();

export type SubmissionTone = 'good' | 'info' | 'warn' | 'bad' | 'muted';
export type SubmissionStatus = { label: string; tone: SubmissionTone; icon: LucideIcon };

export const submissionStatusOf = (row: Pick<ChecklistSubmissionRow, 'verificationStatus' | 'sentBackAt' | 'submittedAt' | 'answered'>): SubmissionStatus => {
  switch (row.verificationStatus) {
    case 'APPROVED':
      return { label: 'Approved', tone: 'good', icon: CheckCircle2 };
    case 'PENDING_APPROVAL':
      return { label: 'Waiting approval', tone: 'info', icon: Clock3 };
    case 'REJECTED':
      return row.sentBackAt
        ? { label: 'Sent back', tone: 'warn', icon: Undo2 }
        : row.submittedAt ? { label: 'Rejected', tone: 'bad', icon: XCircle } : { label: 'Missed', tone: 'bad', icon: CircleOff };
    default:
      return { label: row.answered > 0 ? 'In progress' : 'Not started', tone: 'muted', icon: CircleDashed };
  }
};

export const STATUS_FILTER_OPTIONS: { value: SubmissionStatusFilter; label: string }[] = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'pending', label: 'Waiting approval' },
  { value: 'sent_back', label: 'Sent back' },
  { value: 'not_submitted', label: 'Not submitted' },
  { value: 'all', label: 'Every run' },
];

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

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const keyToDate = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
