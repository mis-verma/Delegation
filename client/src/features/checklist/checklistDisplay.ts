import { CircleDashed, Eye, Send, ShieldCheck, ShieldX, type LucideIcon } from 'lucide-react';
import type { ChecklistRecurrence } from '../../api/checklistDefinitions';
import type { ChecklistVerificationStatus, ChecklistInstanceItem } from '../../api/checklistInstances';
import type { StatusChipStatus } from '../../components/statusChip';
import { isFinishedOnMarks, isPointsScored, scoresOf } from './pointsScore';
import { GOOD_FROM, FAIR_FROM } from '../../lib/scoreBands';
import { ORG_TZ_OFFSET_MS, orgDayKey, startOfOrgDay } from './orgTime';
import { formatClock12, formatDayMonth, formatDayMonthUtc, formatDayMonthYear, formatDayMonthYearUtc, formatDayTimeUtc, formatDayYearTime } from '../../lib/dateFormat';
import { RECURRENCE_LABEL, isDatedRecurrence, leadMs, runEarlyDays, trailMs } from './recurrenceRegistry';

export { RECURRENCE_LABEL };


export const displayTitle = (title: string): string => title.trim().replace(/\.+$/, '');

/** A run title is "Checklist · Place"; split off the place so it can sit on its own line instead of wrapping mid-title. */
export const splitRunTitle = (title: string): { name: string; place: string | null } => {
  const clean = displayTitle(title);
  const at = clean.lastIndexOf(' · ');
  return at > 0 ? { name: clean.slice(0, at), place: clean.slice(at + 3) } : { name: clean, place: null };
};

export const formatDate = (iso: string) => formatDayMonthYearUtc(new Date(iso));

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Exhibition" for a run on an exhibition day (whole-exhibition or fresh each day), else the recurrence name. */
export const runCadenceLabel = (instance: { recurrence: keyof typeof RECURRENCE_LABEL; periodStart: string; periodEnd: string; exhibition?: boolean; scoringMode?: string | null }): string =>
  instance.exhibition || (instance.recurrence === 'DAILY' && new Date(instance.periodEnd).getTime() - new Date(instance.periodStart).getTime() > DAY_MS)
    ? 'Exhibition'
    : isPointsScored(instance) ? `${RECURRENCE_LABEL[instance.recurrence]} audit` : RECURRENCE_LABEL[instance.recurrence];

export const formatPeriodSpan = (instance: { periodStart: string; periodEnd: string }, short = false): string => {
  const fmt = short ? formatDateShort : formatDate;
  const last = new Date(new Date(instance.periodEnd).getTime() - 24 * 60 * 60 * 1000);
  const first = new Date(instance.periodStart);
  if (last.getTime() <= first.getTime()) return fmt(instance.periodStart);
  return `${fmt(instance.periodStart)} to ${fmt(last.toISOString())}`;
};

const formatDateShort = (iso: string) => formatDayMonthUtc(new Date(iso));

export const formatDateTime = (iso: string) => {
  return formatDayYearTime(new Date(iso));
};

export const formatTimeOnly = (iso: string) => formatClock12(new Date(iso));

/** The shortest readable due time for a phone row: "6:30 PM" when it falls today, else "14 Dec". Midnight closes the day before it. */
export const formatShortDue = (ms: number, now: number): string => {
  const due = new Date(ms);
  const wholeDay = due.getHours() === 0 && due.getMinutes() === 0;
  const lastDay = wholeDay ? new Date(ms - 1) : due;
  if (lastDay.toDateString() !== new Date(now).toDateString()) return formatDayMonth(lastDay);
  return wholeDay ? 'today' : formatClock12(due);
};

/** The calendar date in the viewer's own time zone. */
export const formatDateLocal = (iso: string) => formatDayMonthYear(new Date(iso));

export type InstanceProgressStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';

export const instanceProgressStatus = (done: number, total: number): InstanceProgressStatus => {
  if (total > 0 && done === total) return 'COMPLETED';
  if (done > 0) return 'IN_PROGRESS';
  return 'TODO';
};

export const INSTANCE_STATUS_LABEL: Record<InstanceProgressStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
};

export const VERIFICATION_STATUS_LABEL: Record<ChecklistVerificationStatus, string> = {
  NOT_SUBMITTED: 'Not submitted',
  PENDING_APPROVAL: 'Pending approval',
  APPROVED: 'Verified',
  REJECTED: 'Sent back',
};

export const VERIFICATION_CHIP: Record<ChecklistVerificationStatus, { icon: LucideIcon; tone: string }> = {
  NOT_SUBMITTED: { icon: CircleDashed, tone: 'bg-coral-500' },
  PENDING_APPROVAL: { icon: Eye, tone: 'bg-status-verify' },
  APPROVED: { icon: ShieldCheck, tone: 'bg-success-strong' },
  REJECTED: { icon: ShieldX, tone: 'bg-alert' },
};

const verificationChipFor = (run: Pick<ViewableInstance, 'verificationStatus' | 'scoringMode' | 'verifiedAt'>, isComplete: boolean): { icon: LucideIcon; tone: string; label: string } => {
  const status = run.verificationStatus;
  if (isFinishedOnMarks(run)) return { icon: Send, tone: VERIFICATION_CHIP.APPROVED.tone, label: 'Submitted' };
  if (isComplete && status === 'NOT_SUBMITTED') return { icon: Send, tone: 'bg-warning', label: 'Ready to submit' };
  if (isComplete && status === 'REJECTED') return { icon: Send, tone: 'bg-warning', label: 'Fixed, submit again' };
  return { ...VERIFICATION_CHIP[status], label: VERIFICATION_STATUS_LABEL[status] };
};

export const rateWord = (rate: number | null | undefined) => (rate === null || rate === undefined ? 'No data' : rate >= GOOD_FROM ? 'Good' : rate >= FAIR_FROM ? 'Fair' : 'Low');

export const rateToneClass = (rate: number) => {
  if (rate >= GOOD_FROM) return 'text-success';
  if (rate >= FAIR_FROM) return 'text-warning';
  return 'text-danger';
};

export const rateBarClass = (rate: number) => {
  if (rate >= GOOD_FROM) return 'bg-success';
  if (rate >= FAIR_FROM) return 'bg-warning';
  return 'bg-danger';
};

export const inverseRateToneClass = (rate: number) => {
  if (rate <= 20) return 'text-success';
  if (rate <= 50) return 'text-warning';
  return 'text-danger';
};

export const inverseRateBarClass = (rate: number) => {
  if (rate <= 20) return 'bg-success';
  if (rate <= 50) return 'bg-warning';
  return 'bg-danger';
};

export const smallRateToneClass = (rate: number) => {
  if (rate >= GOOD_FROM) return 'text-success';
  if (rate >= FAIR_FROM) return 'text-text-secondary';
  return 'text-danger';
};

export const smallInverseRateToneClass = (rate: number) => {
  if (rate <= 20) return 'text-success';
  if (rate <= 50) return 'text-text-secondary';
  return 'text-danger';
};

export const instanceProgressToneClass = (overdue: boolean, isComplete: boolean) => {
  if (isComplete) return 'text-success';
  if (overdue) return 'text-danger';
  return 'text-primary-600 dark:text-primary-400';
};

type InstanceWindow = {
  periodStart: string;
  periodEnd: string;
  opensTime: string | null;
  cutoffTime: string | null;
  lateUntilTime?: string | null;
  lateDays?: number;
  staysOpen?: boolean;
};

export { ORG_TZ_OFFSET_MS, orgDayKey, orgWeekday, setOrgTzOffsetMinutes } from './orgTime';

export const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

export const todayPeriodBoundIso = (): string => {
  const local = new Date(Date.now() + ORG_TZ_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())).toISOString();
};

type OpeningInstance = Pick<InstanceWindow, 'periodStart' | 'opensTime'> & { recurrence?: ChecklistRecurrence; earlyDays?: number };

const instanceOpensAt = (instance: OpeningInstance): number | null => {
  const [hours, minutes] = instance.opensTime ? instance.opensTime.split(':').map(Number) : [0, 0];
  const start = new Date(instance.periodStart);
  return Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), hours, minutes, 0, 0) - ORG_TZ_OFFSET_MS - leadMs(instance);
};

export const instanceDeadline = (instance: InstanceWindow): number => {
  if (!instance.cutoffTime) return new Date(instance.periodEnd).getTime() - ORG_TZ_OFFSET_MS;
  const [hours, minutes] = instance.cutoffTime.split(':').map(Number);
  const start = new Date(instance.periodStart);
  const deadline = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), hours, minutes, 0, 0));
  if (instance.opensTime && instance.cutoffTime < instance.opensTime) {
    deadline.setUTCDate(deadline.getUTCDate() + 1);
  }
  return deadline.getTime() - ORG_TZ_OFFSET_MS;
};

// A date nobody reaches, the same one the server uses.
const NEVER_CLOSES_MS = Date.parse('2999-12-31');

const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const instanceClosing = (instance: InstanceWindow): number => {
  if (instance.staysOpen) return NEVER_CLOSES_MS;
  const deadline = instanceDeadline(instance);
  if (instance.lateDays) return deadline + instance.lateDays * DAY_MS;
  if (!instance.lateUntilTime || !instance.cutoffTime) return deadline;
  const extra = toMinutes(instance.lateUntilTime) - toMinutes(instance.cutoffTime);
  return extra > 0 ? deadline + extra * 60_000 : deadline;
};

export const isInstanceInLateWindow = (instance: InstanceWindow, isComplete: boolean, now: number = Date.now()): boolean =>
  (!!instance.lateUntilTime || !!instance.lateDays || !!instance.staysOpen) && !isComplete && instanceDeadline(instance) <= now && now < instanceClosing(instance);

/** When a late run stops taking answers. Nothing for one that stays open until it is submitted. */
export const instanceLateUntilLabel = (instance: InstanceWindow): string | null => {
  if (instance.staysOpen) return null;
  if (instance.lateDays) return `the end of ${formatDayMonthUtc(new Date(new Date(instance.periodStart).getTime() + instance.lateDays * DAY_MS))}`;
  return instance.lateUntilTime ? formatClockTime(instance.lateUntilTime) : null;
};

export type KeyDate = { key: 'opens' | 'due' | 'late'; label: string; day: string };

export const instanceKeyDates = (instance: OpeningInstance & { lateDays?: number }): KeyDate[] => {
  if (!isDatedRecurrence(instance.recurrence)) return [];
  const dueMs = new Date(instance.periodStart).getTime();
  const early = runEarlyDays(instance);
  const late = instance.lateDays ?? 0;
  return [
    ...(early > 0 ? [{ key: 'opens' as const, label: 'Opens', day: formatDayMonthUtc(new Date(dueMs - early * DAY_MS)) }] : []),
    { key: 'due', label: 'Due', day: formatDayMonthUtc(new Date(dueMs)) },
    ...(late > 0 ? [{ key: 'late' as const, label: 'Late till', day: formatDayMonthUtc(new Date(dueMs + late * DAY_MS)) }] : []),
  ];
};

export const formatClockTime = (time: string): string => {
  const [hours, minutes] = time.split(':').map(Number);
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
};

export const formatCountdown = (ms: number): string => {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) return hours % 24 === 0 ? `${hours / 24} d` : `${Math.floor(hours / 24)} d ${hours % 24} h`;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
};

export const formatDeadlineTime = (instance: InstanceWindow): string | null => {
  if (!instance.cutoffTime) return null;
  return formatDayTimeUtc(new Date(instanceDeadline(instance) + ORG_TZ_OFFSET_MS));
};

export const isInstanceOverdue = (instance: InstanceWindow, isComplete: boolean, now: number = Date.now()) =>
  !isComplete && instanceDeadline(instance) < now;

export const isInstanceNotYetOpen = (instance: OpeningInstance) => {
  const opensAt = instanceOpensAt(instance);
  return opensAt != null && Date.now() < opensAt;
};

type EndableInstance = InstanceWindow & {
  recurrence: ChecklistRecurrence;
  verificationStatus: ChecklistVerificationStatus;
  items: Pick<ChecklistInstanceItem, 'isDone'>[];
};

export const instanceStartOfOrgDay = startOfOrgDay;

export const instanceDueInDays = (instance: OpeningInstance, now: number = Date.now()): number | null => {
  if (leadMs(instance) === 0) return null;
  const dueDay = Date.parse(`${instance.periodStart.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${orgDayKey(now)}T00:00:00Z`);
  const days = Math.round((dueDay - today) / 86_400_000);
  return days > 0 ? days : null;
};

export const instanceOpensOnLaterDay = (instance: OpeningInstance, now: number = Date.now()): string | null => {
  const opensAt = instanceOpensAt(instance);
  if (opensAt == null || opensAt <= now) return null;
  if (orgDayKey(opensAt) === orgDayKey(now)) return null;
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(opensAt + ORG_TZ_OFFSET_MS));
};

export const isInstanceDoneRecently = (
  instance: { recurrence: ChecklistRecurrence; items: Pick<ChecklistInstanceItem, 'isDone'>[]; completedFirstAt?: string | null },
  now: number = Date.now(),
): boolean => {
  const trail = trailMs(instance.recurrence);
  if (trail === 0) return false;
  if (!instance.completedFirstAt || instance.items.length === 0 || !instance.items.every((i) => i.isDone)) return false;
  return now - new Date(instance.completedFirstAt).getTime() <= trail;
};

export const isInstanceEnded = (instance: EndableInstance, now: number = Date.now()): boolean => {
  if (instance.recurrence === 'ONE_TIME') return false;
  if (instance.verificationStatus === 'REJECTED') return false;
  if (instance.items.length > 0 && instance.items.every((i) => i.isDone)) return false;
  return instanceClosing(instance) <= now;
};

export const isInstanceEndedToday = (instance: EndableInstance, now: number = Date.now()): boolean =>
  isInstanceEnded(instance, now) && instanceClosing(instance) >= instanceStartOfOrgDay(now) - trailMs(instance.recurrence);

export const isChecklistVisibleInWindow = (
  instance: EndableInstance & { completedFirstAt?: string | null },
  now: number = Date.now(),
): boolean => {
  const complete = instance.items.length > 0 && instance.items.every((i) => i.isDone);
  return instanceDeadline(instance) > now
    || isInstanceDoneRecently(instance, now)
    || isInstanceEndedToday(instance, now)
    || isInstanceInLateWindow(instance, complete, now);
};

const END_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const describeInstanceEnd = (deadlineMs: number): string => {
  const local = new Date(deadlineMs + ORG_TZ_OFFSET_MS);
  const h = local.getUTCHours();
  const m = local.getUTCMinutes();
  if (h === 0 && m === 0) {
    const lastDay = new Date(local.getTime() - 24 * 60 * 60_000);
    return `the end of ${lastDay.getUTCDate()} ${END_MONTHS[lastDay.getUTCMonth()]}`;
  }
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} on ${local.getUTCDate()} ${END_MONTHS[local.getUTCMonth()]}`;
};

export const describeDueBy = (deadlineMs: number, now: number = Date.now()): string => {
  const local = new Date(deadlineMs + ORG_TZ_OFFSET_MS);
  const h = local.getUTCHours();
  const m = local.getUTCMinutes();
  const atMidnight = h === 0 && m === 0;
  const dayMs = atMidnight ? deadlineMs - 60_000 : deadlineMs;
  const day = new Date(dayMs + ORG_TZ_OFFSET_MS);
  const isToday = orgDayKey(dayMs) === orgDayKey(now);
  const dayLabel = `${day.getUTCDate()} ${END_MONTHS[day.getUTCMonth()]}`;
  if (atMidnight) return isToday ? 'Due by end of today' : `Due by end of ${dayLabel}`;
  const clock = `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return isToday ? `Due by ${clock}` : `Due by ${clock}, ${dayLabel}`;
};

export const dueTooltip = (instance: InstanceWindow, chipStatus: 'completed' | 'overdue' | 'due', now: number = Date.now()): string | undefined => {
  if (chipStatus === 'completed') return undefined;
  const by = describeDueBy(instanceDeadline(instance), now);
  return chipStatus === 'overdue' ? `Overdue. ${by}, and the deadline has passed.` : by;
};

export type InstanceView = {
  done: number;
  total: number;
  progress: number;
  isComplete: boolean;
  overdue: boolean;
  chipStatus: Extract<StatusChipStatus, 'completed' | 'overdue' | 'due'>;
  progressStatus: InstanceProgressStatus;
  compliance: number | null;
  scored: number;
  good: number;
  verification: { icon: LucideIcon; tone: string; label: string };
  deadlineTime: string | null;
  doneLate: boolean;
  inLateWindow: boolean;
  lateUntil: string | null;
  closed: boolean;
  closedAt: string | null;
  opensOn: string | null;
  dueInDays: number | null;
};

type ViewableInstance = InstanceWindow & { items: ChecklistInstanceItem[]; verificationStatus: ChecklistVerificationStatus; completedFirstAt?: string | null; scoringMode?: string | null; verifiedAt?: string | null };

export const getInstanceView = (instance: ViewableInstance, now: number = Date.now()): InstanceView => {
  const scores = scoresOf(instance);
  const isComplete = instance.items.length > 0 && instance.items.every(i => i.isDone || i.isNotApplicable);
  const overdue = isInstanceOverdue(instance, isComplete, now);
  const closed = !isComplete
    && instance.verificationStatus !== 'REJECTED'
    && (instance as { recurrence?: string }).recurrence !== 'ONE_TIME'
    && instanceClosing(instance) <= now;
  return {
    done: scores.done,
    total: scores.total,
    progress: scores.completion,
    isComplete,
    overdue,
    chipStatus: isComplete ? 'completed' : overdue ? 'overdue' : 'due',
    progressStatus: isComplete ? 'COMPLETED' : scores.done > 0 ? 'IN_PROGRESS' : 'TODO',
    compliance: scores.compliance,
    scored: scores.scored,
    good: scores.good,
    verification: verificationChipFor(instance, isComplete),
    deadlineTime: formatDeadlineTime(instance),
    doneLate: isComplete && !!instance.completedFirstAt && new Date(instance.completedFirstAt).getTime() > instanceDeadline(instance),
    inLateWindow: isInstanceInLateWindow(instance, isComplete, now),
    lateUntil: instanceLateUntilLabel(instance),
    closed,
    closedAt: closed ? formatDayTimeUtc(new Date(instanceClosing(instance) + ORG_TZ_OFFSET_MS)) : null,
    opensOn: instanceOpensOnLaterDay(instance),
    dueInDays: instanceDueInDays(instance, now),
  };
};

/** A run given ahead of its opening day has no due or overdue signal yet, only the day it opens. */
export const isNotOpenYet = (view: Pick<InstanceView, 'opensOn' | 'dueInDays'>): boolean => !!view.opensOn && view.dueInDays === null;

/** Finished or handed in, so what matters now is the approval and no longer the deadline. */
export const isUnderReview = (instance: { verificationStatus: ChecklistVerificationStatus }, view: Pick<InstanceView, 'isComplete'>): boolean =>
  view.isComplete || instance.verificationStatus !== 'NOT_SUBMITTED';

/** "7:30 PM" when the run is due on the one day it already shows, else the day and time. */
export const formatDueShort = (instance: InstanceWindow & { recurrence: ChecklistRecurrence }): string | null => {
  if (!instance.cutoffTime) return null;
  const oneDay = isDatedRecurrence(instance.recurrence) || new Date(instance.periodEnd).getTime() - new Date(instance.periodStart).getTime() <= DAY_MS;
  const nextDay = !!instance.opensTime && instance.cutoffTime < instance.opensTime;
  return oneDay && !nextDay ? formatClockTime(instance.cutoffTime) : formatDeadlineTime(instance);
};

type FlaggableItem = Pick<ChecklistInstanceItem, 'itemType' | 'booleanAnswer' | 'yesActions' | 'noActions'>;

const isGatedBooleanItem = (item: FlaggableItem) => {
  if (item.itemType !== 'YES_NO' && item.itemType !== 'PASS_FAIL') return false;
  const noCount = item.noActions?.length ?? 0;
  const yesCount = item.yesActions?.length ?? 0;
  const noGated = noCount > 0 && yesCount === 0;
  const yesGated = yesCount > 0 && noCount === 0;
  return noGated || yesGated;
};

export const isFlaggedAnswer = (item: FlaggableItem) => {
  if (!isGatedBooleanItem(item)) return false;
  if (item.booleanAnswer === 'NO') return (item.noActions?.length ?? 0) > 0;
  if (item.booleanAnswer === 'YES') return (item.yesActions?.length ?? 0) > 0;
  return false;
};

export const complianceToneClass = (percent: number): string =>
  percent >= 90 ? 'text-success' : percent >= 70 ? 'text-warning' : 'text-danger';
