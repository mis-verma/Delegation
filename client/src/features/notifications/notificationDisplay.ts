import {
  Activity, AlarmClock, ArrowRightCircle, Ban, Bell, CalendarClock, CalendarOff, CheckSquare, ClipboardCheck, DoorOpen, Flag, Handshake, Hourglass, Layers, ListTodo, MessageSquare, PauseCircle, ShieldCheck, ShieldQuestion, Siren, TicketCheck, UserCheck, UserPlus, UserX, XCircle, type LucideIcon,
} from 'lucide-react';
import type { FilterPill } from '../../components/filterPills';
import type { Notification } from '@/api/notifications';

const OUTCOME: Array<{ match: string; icon: LucideIcon; tile: string }> = [
  { match: 'ESCALATION', icon: Siren, tile: 'bg-alert text-white' },
  { match: 'RISK_CRITICAL', icon: Siren, tile: 'bg-alert text-white' },
  { match: 'BACKUP_FAILED', icon: Siren, tile: 'bg-alert text-white' },
  { match: 'DECLINED', icon: Ban, tile: 'bg-alert text-white' },
  { match: 'AWAITING_HEAD_ESCALATION', icon: Siren, tile: 'bg-alert text-white' },
  { match: 'TICKET_STALE', icon: Activity, tile: 'bg-alert text-white' },
  { match: 'AWAITING_HEAD', icon: ShieldQuestion, tile: 'bg-alert text-white' },
  { match: 'TICKET_PROGRESS', icon: Activity, tile: 'bg-alert text-white' },
  { match: 'HOD_APPROVED', icon: ShieldCheck, tile: 'bg-primary-600 text-white' },
  { match: 'DUE_SOON', icon: AlarmClock, tile: 'bg-alert text-white' },
  { match: 'HANDED_OVER', icon: Handshake, tile: 'bg-primary-600 text-white' },
  { match: 'COMMENT', icon: MessageSquare, tile: 'bg-info text-white' },
  { match: 'OPENED', icon: DoorOpen, tile: 'bg-success-strong text-white' },
  { match: 'DUE_COUNTDOWN', icon: CalendarClock, tile: 'bg-primary-600 text-white' },
  { match: 'UPCOMING', icon: CalendarClock, tile: 'bg-primary-600 text-white' },
  { match: 'REVIEWER_ADDED', icon: UserPlus, tile: 'bg-primary-600 text-white' },
  { match: 'UNCLAIMED', icon: UserX, tile: 'bg-alert text-white' },
  { match: 'UNASSIGNED', icon: UserX, tile: 'bg-alert text-white' },
  { match: '_STATUS', icon: ArrowRightCircle, tile: 'bg-info text-white' },
  { match: 'APPROVED', icon: ShieldCheck, tile: 'bg-success-strong text-white' },
  { match: 'REJECTED', icon: XCircle, tile: 'bg-alert text-white' },
  { match: 'OVERDUE', icon: AlarmClock, tile: 'bg-alert text-white' },
  { match: 'FLAG', icon: Flag, tile: 'bg-alert text-white' },
  { match: 'ON_HOLD', icon: PauseCircle, tile: 'bg-alert text-white' },
  { match: 'PENDING_VERIFICATION', icon: Hourglass, tile: 'bg-alert text-white' },
  { match: 'REMINDER', icon: AlarmClock, tile: 'bg-alert text-white' },
];

const KIND: Array<{ match: string; icon: LucideIcon; tile: string; label: string }> = [
  { match: 'TICKET', icon: TicketCheck, tile: 'bg-primary-600 text-white', label: 'Ticket' },
  { match: 'TASK', icon: CheckSquare, tile: 'bg-info text-white', label: 'Delegation' },
  { match: 'CHECKLIST', icon: ClipboardCheck, tile: 'bg-coral-600 text-white', label: 'Checklist' },
  { match: 'LEAVE', icon: CalendarOff, tile: 'bg-success-strong text-white', label: 'Leave' },
  { match: 'TODO', icon: ListTodo, tile: 'bg-primary-600 text-white', label: 'To-do' },
  { match: 'APPROVAL_COVER', icon: UserCheck, tile: 'bg-primary-600 text-white', label: 'Approval cover' },
  { match: 'ACCESS', icon: UserPlus, tile: 'bg-primary-600 text-white', label: 'Access' },
];

export const notificationLook = (type: string) => {
  const kind = KIND.find((k) => type.startsWith(k.match));
  const outcome = OUTCOME.find((o) => type.includes(o.match));
  return {
    icon: outcome?.icon ?? kind?.icon ?? Bell,
    tile: outcome?.tile ?? kind?.tile ?? 'bg-surface-hover text-text-muted',
    kindLabel: kind?.label ?? 'Update',
  };
};

// One notice about several checklists has no single run to open. Keep in step with pathFor in server/src/modules/notifications/pushRules.ts.
const MY_CHECKLISTS_TYPES: ReadonlySet<string> = new Set(['CHECKLIST_REMINDER_NUDGE', 'CHECKLIST_UPCOMING', 'CHECKLIST_DUE_COUNTDOWN', 'CHECKLIST_OVERDUE']);

export const notificationPath = (n: Pick<Notification, 'ticketId' | 'taskId' | 'checklistInstanceId'> & { type?: string }) => {
  if (n.type?.startsWith('SYSTEM_')) return '/admin/system-health';
  if (n.type === 'WORK_HANDED_OVER') return '/';
  if (n.type?.startsWith('LEAVE_')) return '/leave';
  if (n.type?.startsWith('ACCESS_')) return '/admin/directory?tab=users';
  if (n.type?.startsWith('TODO_')) return '/todo';
  if (n.type?.startsWith('APPROVAL_COVER_')) return '/tickets/approvals';
  if (n.ticketId) return `/tickets?open=${n.ticketId}`;
  if (n.taskId) return `/tasks?open=${n.taskId}`;
  if (n.checklistInstanceId) return `/checklists/${n.checklistInstanceId}`;
  if (n.type && MY_CHECKLISTS_TYPES.has(n.type)) return '/checklists';
  return null;
};

export const formatNotificationTime = (iso: string) => {
  const date = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  if (date.toDateString() === now.toDateString()) return `Today, ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  const day = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
  return `${day}, ${time}`;
};

export const formatRelativeShort = (iso: string) => {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
};

export interface NotificationGroup {
  label: 'Today' | 'Yesterday' | 'Earlier';
  items: Notification[];
}

export const groupNotifications = (list: Notification[]): NotificationGroup[] => {
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const buckets: NotificationGroup[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Earlier', items: [] },
  ];
  const bucketOf: Record<string, NotificationGroup> = { [now.toDateString()]: buckets[0], [yesterday.toDateString()]: buckets[1] };
  for (const n of list) (bucketOf[new Date(n.createdAt).toDateString()] ?? buckets[2]).items.push(n);
  return buckets.filter((b) => b.items.length > 0);
};

export type NotificationEntry =
  | { kind: 'single'; item: Notification }
  | { kind: 'cluster'; type: string; items: Notification[] };

const CLUSTER_MIN = 3;

export const clusterNotifications = (list: Notification[]): NotificationEntry[] => {
  const byType = new Map<string, Notification[]>();
  for (const n of list) byType.set(n.type, [...(byType.get(n.type) ?? []), n]);
  const placed = new Set<string>();
  const entries: NotificationEntry[] = [];
  for (const n of list) {
    const same = byType.get(n.type) ?? [n];
    if (same.length < CLUSTER_MIN) {
      entries.push({ kind: 'single', item: n });
      continue;
    }
    if (placed.has(n.type)) continue;
    placed.add(n.type);
    entries.push({ kind: 'cluster', type: n.type, items: same });
  }
  return entries;
};

export const clusterSubjects = (list: Notification[]): string[] =>
  list.map((n) => /"([^"]+)"/.exec(n.message)?.[1] ?? n.title);

export type KindFilter = 'all' | 'tickets' | 'delegations' | 'checklists' | 'other';

const KIND_FILTER_LABELS: Record<Exclude<KindFilter, 'all' | 'other'>, string> = {
  tickets: 'Ticket',
  delegations: 'Delegation',
  checklists: 'Checklist',
};

const MAIN_KIND_LABELS = new Set(Object.values(KIND_FILTER_LABELS));

export const matchesKind = (type: string, filter: KindFilter) => {
  if (filter === 'all') return true;
  const label = notificationLook(type).kindLabel;
  return filter === 'other' ? !MAIN_KIND_LABELS.has(label) : label === KIND_FILTER_LABELS[filter];
};

export const KIND_FILTERS: readonly FilterPill<KindFilter>[] = [
  { key: 'all', label: 'Everything', short: 'All', icon: Layers, tone: 'bg-primary-700 dark:bg-primary-600' },
  { key: 'tickets', label: 'Tickets', icon: TicketCheck, tone: 'bg-solid-ticket' },
  { key: 'delegations', label: 'Delegations', short: 'Delegation', icon: CheckSquare, tone: 'bg-solid-delegation' },
  { key: 'checklists', label: 'Checklists', icon: ClipboardCheck, tone: 'bg-solid-checklist' },
  { key: 'other', label: 'Other', icon: Bell, tone: 'bg-solid-muted' },
];
