import { CalendarOff, Check, Hourglass, X } from 'lucide-react';
import type { LeaveEntry, LeaveStatus } from '../../api/leave';
import { halfText, isHalfDay } from '../../lib/dayPart';
import { dayRangeText } from '../../lib/dayText';
import { hodWaitOf, type HodWait } from '../../lib/hodLate';
import type { PhoneStatus } from '../tasks/phone/phoneTaskDisplay';

const DAY_MS = 86_400_000;

const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);
export const addDays = (date: string, n: number) => new Date(asUtc(date).getTime() + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((asUtc(to).getTime() - asUtc(from).getTime()) / DAY_MS);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export type LeaveSpan = Pick<LeaveEntry, 'startDate' | 'endDate' | 'dayPart'>;

/** "Tue 5 Jan to Fri 8 Jan", or "Tue 5 Jan, first half". */
export const leaveRange = (entry: LeaveSpan) => [dayRangeText(entry.startDate, entry.endDate), halfText(entry.dayPart)].filter(Boolean).join(', ');
export const leaveDays = (entry: LeaveSpan) => (isHalfDay(entry.dayPart) ? 'Half day' : plural(daysBetween(entry.startDate, entry.endDate) + 1, 'day'));
/** The two halves of one day are apart. */
export const overlaps = (a: LeaveSpan, b: LeaveSpan) =>
  a.startDate <= b.endDate && b.startDate <= a.endDate && (a.dayPart === b.dayPart || !isHalfDay(a.dayPart) || !isHalfDay(b.dayPart));

const SATURDAY = 6;

/** Ready picks for the usual leave. A week runs from Monday to Saturday, and this week starts today. */
export const quickLeaves = (today: string): { value: string; label: string; from: string; to: string }[] => {
  const weekday = asUtc(today).getUTCDay();
  const saturday = addDays(today, SATURDAY - weekday);
  const monday = addDays(today, weekday === 0 ? 1 : 8 - weekday);
  const picks = [
    { value: 'today', label: 'Today', from: today, to: today },
    { value: 'tomorrow', label: 'Tomorrow', from: addDays(today, 1), to: addDays(today, 1) },
    { value: 'three', label: 'Next 3 days', from: today, to: addDays(today, 2) },
    // On a Saturday or Sunday the working week is over.
    { value: 'week', label: 'This week', from: today, to: weekday === 0 ? today : saturday },
    { value: 'nextWeek', label: 'Next week', from: monday, to: addDays(monday, 5) },
    { value: 'seven', label: 'Next 7 days', from: today, to: addDays(today, 6) },
  ];
  return picks.filter((pick, i) => picks.findIndex((p) => p.from === pick.from && p.to === pick.to) === i);
};

/** "1 ticket and 2 delegations", or nothing when all is handed over. */
export const openWorkText = (work: Pick<LeaveEntry, 'openTickets' | 'openDelegations'>) =>
  [work.openTickets > 0 && plural(work.openTickets, 'ticket'), work.openDelegations > 0 && plural(work.openDelegations, 'delegation')]
    .filter(Boolean)
    .join(' and ');

/** The ready reasons, most used first. Saved leave starts with one of these words, so a word that was in use stays. */
export const LEAVE_REASONS = [
  'Sick', 'Casual', 'Week off', 'Official work',
  'Holiday', 'Emergency', 'Personal', 'Work from home',
  'Comp off', 'Family', 'Wedding', 'Earned leave',
  'Funeral', 'Maternity', 'Paternity', 'Travel',
] as const;
export type LeaveReason = (typeof LEAVE_REASONS)[number];
export const REASON_MAX = 191;
const REASON_JOIN = ' · ';

/** One field holds both the picked reason and the remark, e.g. "Sick · Fever, back on Monday". */
export const joinReason = (kind: string | null, remark: string) => [kind, remark.trim()].filter(Boolean).join(REASON_JOIN).slice(0, REASON_MAX);

export const splitReason = (stored: string | null): { kind: LeaveReason | null; remark: string } => {
  const text = stored?.trim() ?? '';
  const kind = LEAVE_REASONS.find((r) => text === r || text.startsWith(r + REASON_JOIN)) ?? null;
  return { kind, remark: kind ? text.slice(kind.length + REASON_JOIN.length) : text };
};

export const isAwaitingDecision = (entry: Pick<LeaveEntry, 'status'>) => entry.status === 'PENDING' || entry.status === 'PENDING_FINAL';

export type StatusFilter = 'all' | 'pending' | 'approved' | 'declined';
export const STATUS_FILTERS: readonly { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'declined', label: 'Rejected' },
];
export const STATUS_FILTER_OF: Record<LeaveStatus, Exclude<StatusFilter, 'all'>> = { PENDING: 'pending', PENDING_FINAL: 'pending', APPROVED: 'approved', DECLINED: 'declined' };

export type LeavePhase = 'now' | 'coming' | 'recent';
export const PHASE_LABEL: Record<LeavePhase, string> = { now: 'Away now', coming: 'Coming up', recent: 'Last 30 days' };

export const phaseOf = (entry: Pick<LeaveSpan, 'startDate' | 'endDate'>, today: string): LeavePhase => {
  if (entry.startDate > today) return 'coming';
  return entry.endDate < today ? 'recent' : 'now';
};

export type LeaveGroupKey = 'decide' | 'mine' | 'waiting' | LeavePhase;
export const LEAVE_GROUPS: readonly LeaveGroupKey[] = ['decide', 'mine', 'waiting', 'now', 'coming', 'recent'];

/** Which part of the list a leave belongs to. Someone who only sees their own leave keeps all of it together. */
export const leaveGroupOf = (entry: LeaveEntry, today: string, ownTogether: boolean): LeaveGroupKey => {
  if (entry.mine && (ownTogether || entry.status !== 'APPROVED')) return 'mine';
  if (isAwaitingDecision(entry)) return entry.canDecide ? 'decide' : 'waiting';
  return entry.status === 'DECLINED' ? 'recent' : phaseOf(entry, today);
};

const waitingFor = (entry: LeaveEntry) => {
  if (entry.canDecide) return 'you';
  return entry.awaitsHod ? 'the team head' : 'Admin or PC';
};

export const leaveStatusOf = (entry: LeaveEntry, today: string): PhoneStatus => {
  if (isAwaitingDecision(entry)) return { label: `Waiting for ${waitingFor(entry)}`, icon: Hourglass, tone: 'bg-status-verify' };
  if (entry.status === 'DECLINED') return { label: 'Rejected', icon: X, tone: 'bg-alert' };
  if (phaseOf(entry, today) === 'now') return { label: isHalfDay(entry.dayPart) ? `Off today, ${halfText(entry.dayPart)}` : 'Away now', icon: CalendarOff, tone: 'bg-solid-muted' };
  return { label: 'Approved', icon: Check, tone: 'bg-success-strong' };
};

const RECENT_DAYS = 30;

/** What else this person had off in the last 30 days, so that whoever decides sees when it adds up. */
export const recentLeaveText = (all: readonly LeaveEntry[], entry: LeaveEntry, today: string): string => {
  const since = addDays(today, -RECENT_DAYS);
  const taken = all.filter((e) => e.userId === entry.userId && e.id !== entry.id && e.status === 'APPROVED' && e.startDate <= today && e.endDate >= since);
  if (!taken.length) return 'No other leave';
  const days = taken.reduce((sum, e) => sum + (isHalfDay(e.dayPart)
    ? 0.5
    : daysBetween(e.startDate > since ? e.startDate : since, e.endDate < today ? e.endDate : today) + 1), 0);
  return `${plural(taken.length, 'leave')}, ${days === 0.5 ? 'half a day' : plural(days, 'day')}`;
};

/** The name a leave goes by in the list and on its page. */
export const leaveTitle = (entry: LeaveEntry) => (entry.mine ? 'Your leave' : entry.userName);

/** How late the HOD is with a colleague's request, or null when it isn't the HOD's to decide or is still within the days allowed. */
export const hodWaitOfLeave = (entry: Pick<LeaveEntry, 'status' | 'mine' | 'awaitsHod' | 'createdAt'>, now: number): HodWait | null =>
  isAwaitingDecision(entry) && entry.awaitsHod && !entry.mine ? hodWaitOf(Date.parse(entry.createdAt), now) : null;

const HOUR_MS = 3_600_000;

/** A length of time in its two largest units, such as "1 day 4 h", "5 h" or "20 min". */
const spanText = (ms: number): string => {
  const hours = Math.floor(ms / HOUR_MS);
  if (hours < 1) return `${Math.max(1, Math.floor(ms / 60_000))} min`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return [days > 0 && plural(days, 'day'), rest > 0 && `${rest} h`].filter(Boolean).join(' ');
};

export interface DecisionTime {
  late: boolean;
  text: string;
}

/** How a decision stands against its one day: the time left while it waits, how late it is, or how late it was. Null when it was decided in time. */
export const decisionTime = (entry: Pick<LeaveEntry, 'status' | 'decideBy' | 'decidedAt'>, now: number): DecisionTime | null => {
  if (!entry.decideBy) return null;
  const waiting = isAwaitingDecision(entry);
  if (!waiting && !entry.decidedAt) return null;
  const over = (waiting ? now : Date.parse(entry.decidedAt!)) - Date.parse(entry.decideBy);
  if (over > 0) return { late: true, text: waiting ? `${spanText(over)} late` : `decided ${spanText(over)} late` };
  return waiting ? { late: false, text: `${spanText(-over)} left` } : null;
};

interface RemoveCopy {
  /** The button that asks for it. */
  action: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  toast: string;
}

/** What the withdraw, cancel and remove buttons say, which depends on whose leave it is and how far it got. */
export const removeCopy = (entry: LeaveEntry, today: string): RemoveCopy => {
  const range = leaveRange(entry);
  const started = entry.startDate <= today;
  if (entry.mine) {
    if (entry.status === 'DECLINED') return { action: 'Remove from my list', title: 'Remove this from your list?', description: `${range}. It was rejected, so nothing else changes.`, confirmLabel: 'Remove', cancelLabel: 'Keep it', toast: 'Removed from your list.' };
    if (entry.status === 'APPROVED') return { action: 'Cancel leave', title: 'Cancel your leave?', description: `${range}. You will be expected at work, and your checklists will come back.`, confirmLabel: 'Cancel leave', cancelLabel: 'Keep my leave', toast: 'Leave cancelled. Your checklists come back.' };
    return { action: 'Withdraw request', title: 'Withdraw your request?', description: `${range}. ${entry.awaitsHod ? 'Your team head' : 'Admin or PC'} will no longer see it.`, confirmLabel: 'Withdraw', cancelLabel: 'Keep it', toast: 'Request withdrawn.' };
  }
  const first = entry.userName.split(' ')[0];
  if (isAwaitingDecision(entry)) return { action: 'Remove request', title: 'Remove this request?', description: `${entry.userName}, ${range}. It is deleted without an answer. Reject it instead if ${first} should be told why.`, confirmLabel: 'Remove', cancelLabel: 'Keep it', toast: 'Request removed.' };
  return {
    action: 'Remove leave',
    title: 'Remove this leave?',
    description: `${entry.userName}, ${range}. ${first} will be expected at work, and the checklists will come back${started ? ' for the days still ahead' : ''}.`,
    confirmLabel: 'Remove leave',
    cancelLabel: 'Keep it',
    toast: 'Leave removed. The checklists come back.',
  };
};
