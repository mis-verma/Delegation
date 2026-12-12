import type { ChecklistSubmissionRow, SubmissionStatusFilter } from '../../../api/checklistReports';

/** A short code people can read out and search for; the full id stays in the link. */
export const shortSubmissionId = (id: string) => id.slice(-8).toUpperCase();

export type SubmissionTone = 'good' | 'info' | 'warn' | 'bad' | 'muted';

export const submissionStatusOf = (row: Pick<ChecklistSubmissionRow, 'verificationStatus' | 'sentBackAt' | 'submittedAt' | 'answered'>): { label: string; tone: SubmissionTone } => {
  switch (row.verificationStatus) {
    case 'APPROVED':
      return { label: 'Approved', tone: 'good' };
    case 'PENDING_APPROVAL':
      return { label: 'Waiting approval', tone: 'info' };
    case 'REJECTED':
      return row.sentBackAt ? { label: 'Sent back', tone: 'warn' } : row.submittedAt ? { label: 'Rejected', tone: 'bad' } : { label: 'Missed', tone: 'bad' };
    default:
      return row.answered > 0 ? { label: 'In progress', tone: 'muted' } : { label: 'Not started', tone: 'muted' };
  }
};

export const SUBMISSION_TONE_CLASS: Record<SubmissionTone, string> = {
  good: 'border-success/45 bg-success/10 text-success-strong dark:text-success',
  info: 'border-vivid-blue/40 bg-vivid-blue/10 text-vivid-blue-text',
  warn: 'border-warning/45 bg-warning/10 text-warning',
  bad: 'border-danger/40 bg-danger/10 text-danger',
  muted: 'border-text-muted/40 bg-text-muted/10 text-text-secondary',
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

export const formatDateTime = (iso: string | null | undefined) => (iso ? DATE_TIME.format(new Date(iso)) : '-');

/** Run periods are calendar days; a span shows both ends. */
export const formatPeriod = (start: string, end: string) => {
  const a = DAY.format(new Date(start));
  const b = DAY.format(new Date(end));
  return a === b ? a : `${a} to ${b}`;
};

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const keyToDate = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
