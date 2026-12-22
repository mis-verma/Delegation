import { formatClock12, formatDayMonth, formatDayTime } from '../../lib/dateFormat';
import type { LucideIcon } from 'lucide-react';
import { PRIORITY_CHIP_META } from '../../components/priorityChip';
import type { Ticket, TicketStatus } from '../../api/ticket';
import { TICKET_STATUS_LABEL } from '../../lib/ticketStatusLabel';
import { tatState, type TatResult } from '../../lib/tat';

export const formatAge = (iso: string): string => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return 'Today';
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.floor(days / 7)}w`;
  return `${Math.floor(days / 30)}mo`;
};

export const ticketCategoryText = (ticket: Pick<Ticket, 'category' | 'subcategory'>): string | null =>
  [ticket.category?.name, ticket.category && ticket.subcategory?.name].filter(Boolean).join(' / ') || null;

export const ticketCode = (id: string) => `TICK-${id ? id.slice(0, 6).toUpperCase() : '------'}`;

export const formatShortDateTime = (iso: string) => formatDayTime(new Date(iso));

export const STATUS_CONFIG: Record<TicketStatus, { label: string; className: string; dot: string }> = {
  OPEN: {
    label: TICKET_STATUS_LABEL.OPEN,
    className: 'bg-surface-hover text-text-secondary ring-border',
    dot: 'bg-text-muted',
  },
  IN_PROGRESS: {
    label: TICKET_STATUS_LABEL.IN_PROGRESS,
    className: 'bg-warning/10 text-warning ring-warning/20',
    dot: 'bg-warning',
  },
  PENDING_APPROVAL: {
    label: TICKET_STATUS_LABEL.PENDING_APPROVAL,
    className: 'bg-status-approve/10 text-status-approve ring-status-approve/20',
    dot: 'bg-status-approve',
  },
  CLOSED: {
    label: TICKET_STATUS_LABEL.CLOSED,
    className: 'bg-success/10 text-success ring-success/20',
    dot: 'bg-success',
  },
  ON_HOLD: {
    label: TICKET_STATUS_LABEL.ON_HOLD,
    className: 'bg-surface-hover text-text-muted ring-border',
    dot: 'bg-border',
  },
};

export const PRIORITY_CONFIG: Record<Ticket['priority'], { label: string; className: string; accent: string; stripe: string; bar: string; solid: string; icon: LucideIcon }> = {
  LOW: {
    ...PRIORITY_CHIP_META.low,
    className: 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-priority-low/30 bg-priority-low/10 px-2.5 py-0.5 text-xs font-semibold text-priority-low-ink transition-all',
    accent: 'bg-priority-low',
    stripe: 'bg-priority-low/50',
    bar: 'bg-priority-low',
  },
  MEDIUM: {
    ...PRIORITY_CHIP_META.medium,
    className: 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-priority-medium/30 bg-priority-medium/10 px-2.5 py-0.5 text-xs font-semibold text-priority-medium-ink transition-all',
    accent: 'bg-priority-medium',
    stripe: 'bg-priority-medium/50',
    bar: 'bg-priority-medium',
  },
  HIGH: {
    ...PRIORITY_CHIP_META.high,
    className: 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-priority-high/30 bg-priority-high/10 px-2.5 py-0.5 text-xs font-semibold text-priority-high-ink transition-all',
    accent: 'bg-priority-high',
    stripe: 'bg-priority-high/50',
    bar: 'bg-priority-high',
  },
  CRITICAL: {
    ...PRIORITY_CHIP_META.critical,
    className: 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent bg-linear-to-r from-priority-high to-priority-critical px-2.5 py-0.5 text-xs font-bold text-white transition-all',
    accent: 'bg-white',
    stripe: 'bg-priority-critical/80',
    bar: 'bg-priority-critical',
  },
};

export const hoursUntil = (due: Date, now = Date.now()): number =>
  Math.max(1 / 60, Math.round(((due.getTime() - now) / 3_600_000) * 10_000) / 10_000);

const formatClockShort = (d: Date) => formatClock12(d);

export const formatDueLabel = (
  ticket: Pick<Ticket, 'tatDueAt' | 'status' | 'isOverdue'>,
): { text: string; label: string; overdue: boolean; today: boolean } | null => {
  if (!ticket.tatDueAt) return null;
  const startOfDay = (d: Date) => new Date(d).setHours(0, 0, 0, 0);
  const due = new Date(ticket.tatDueAt);
  if (isNaN(due.getTime())) return null;
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / 86_400_000);
  const day = formatDayMonth(due);
  const overdue = ticket.isOverdue && ticket.status !== 'CLOSED' && ticket.status !== 'PENDING_APPROVAL';
  const text = overdue
    ? `Late since ${days === 0 ? formatClockShort(due) : day}`
    : `Due ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : day}, ${formatClockShort(due)}`;
  const today = !overdue && days === 0 && ticket.status !== 'CLOSED' && ticket.status !== 'PENDING_APPROVAL';
  return { text, label: text, overdue, today };
};

/** Work counts as finished when it is closed, or handed in for approval (the assignee's clock stops there). */
export const ticketTat = (
  ticket: Pick<Ticket, 'tatDueAt' | 'status' | 'closedAt' | 'submittedAt' | 'verifiedAt'>,
  now: number,
): TatResult => {
  const finished = ticket.status === 'CLOSED' || ticket.status === 'PENDING_APPROVAL';
  const doneAt = finished ? ticket.submittedAt ?? ticket.closedAt ?? ticket.verifiedAt ?? null : null;
  return tatState({ dueAt: ticket.tatDueAt, doneAt, done: finished, now });
};

/** "Due today, 6:00 PM" under a heading that already says Due: "Today, 6:00 PM". */
export const dueValueText = (text: string) => text.replace(/^Due\s+/i, '').replace(/^./, (c) => c.toUpperCase());
