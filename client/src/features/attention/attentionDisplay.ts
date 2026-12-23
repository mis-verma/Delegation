import {
  Check,
  Minus,
  X,
  CalendarX2, CheckCircle2, CircleDashed, ClipboardX, Clock3, Hourglass, Repeat, Send, TicketX, Timer, Undo2, type LucideIcon,
} from 'lucide-react';
import type { AttentionLevel, DayCell, DayState, PersonAttentionDetail, PersonStatus, RunState } from '../../api/exceptions';
import { GOOD_FROM, FAIR_FROM } from '../../lib/scoreBands';

export type AttentionChip = { key: string; icon: LucideIcon; label: string; tone: string; text?: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const LEVEL_LOOK: Record<AttentionLevel, { ring: string; dot: string; text: string; label: string; soft: string }> = {
  red: { ring: 'ring-vivid-red', dot: 'bg-vivid-red', text: 'text-vivid-red-text', label: 'Needs you now', soft: 'bg-vivid-red/10 dark:bg-vivid-red/15' },
  orange: { ring: 'ring-vivid-sky', dot: 'bg-vivid-sky', text: 'text-vivid-sky-text', label: 'Falling behind', soft: 'bg-vivid-sky/10 dark:bg-vivid-sky/15' },
};

export const attentionChips = (p: PersonStatus): AttentionChip[] => {
  const chips: AttentionChip[] = [];
  if (p.missedRuns > 0) chips.push({ key: 'missed', icon: ClipboardX, label: `${plural(p.missedRuns, 'checklist')} not filled`, tone: 'bg-vivid-red', text: 'text-vivid-red-text' });
  if (p.closingSoon > 0) chips.push({ key: 'soon', icon: Timer, label: p.closingSoon === 1 ? 'Closes within the hour' : `${p.closingSoon} close within the hour`, tone: 'bg-vivid-red', text: 'text-vivid-red-text' });
  if (p.overdueTickets > 0) chips.push({ key: 'tickets', icon: TicketX, label: `${plural(p.overdueTickets, 'ticket')} overdue`, tone: 'bg-vivid-red', text: 'text-vivid-red-text' });
  if (p.overdueDelegations > 0) chips.push({ key: 'delegations', icon: CalendarX2, label: `${plural(p.overdueDelegations, 'delegation')} overdue`, tone: 'bg-vivid-red', text: 'text-vivid-red-text' });
  if (p.notStartedRuns > 0) chips.push({ key: 'notStarted', icon: CircleDashed, label: `${p.notStartedRuns} not started`, tone: 'bg-vivid-sky', text: 'text-vivid-sky-text' });
  if (p.toSubmitRuns > 0) chips.push({ key: 'submit', icon: Send, label: `${p.toSubmitRuns} to submit`, tone: 'bg-vivid-sky', text: 'text-vivid-sky-text' });
  if (p.sentBackRuns > 0) chips.push({ key: 'sentBack', icon: Undo2, label: `${p.sentBackRuns} sent back`, tone: 'bg-vivid-sky', text: 'text-vivid-sky-text' });
  if (p.missedStreak >= 2) chips.push({ key: 'streak', icon: Repeat, label: `Missed ${p.missedStreak} days running`, tone: 'bg-vivid-blue', text: 'text-vivid-blue-text' });
  return chips;
};

export const RUN_LOOK: Record<RunState, { label: string; icon: LucideIcon; tone: string; text?: string }> = {
  missed: { label: 'Not filled', icon: ClipboardX, tone: 'bg-vivid-red', text: 'text-vivid-red-text' },
  sent_back: { label: 'Sent back', icon: Undo2, tone: 'bg-vivid-sky', text: 'text-vivid-sky-text' },
  not_started: { label: 'Not started', icon: CircleDashed, tone: 'bg-vivid-sky', text: 'text-vivid-sky-text' },
  in_progress: { label: 'In progress', icon: Hourglass, tone: 'bg-primary-600 dark:bg-primary-400' },
  to_submit: { label: 'Not submitted', icon: Send, tone: 'bg-vivid-sky', text: 'text-vivid-sky-text' },
  upcoming: { label: 'Opens later', icon: Clock3, tone: 'bg-text-muted' },
  submitted: { label: 'Submitted', icon: CheckCircle2, tone: 'bg-vivid-green', text: 'text-vivid-green-text' },
};

export const DAY_LOOK: Record<DayState, { cell: string; label: string; glyph: LucideIcon | null }> = {
  // Soft filled discs, not thick rings: a month of misses reads as a calm red row, not a wall of crosses.
  done: { cell: 'rounded-full bg-vivid-green/15 text-vivid-green-text dark:bg-vivid-green/20', label: 'All filled', glyph: Check },
  partial: { cell: 'rounded-full bg-gold/25 text-gold-deep dark:text-gold', label: 'Some not filled', glyph: Minus },
  missed: { cell: 'rounded-full bg-vivid-red/12 text-vivid-red-text dark:bg-vivid-red/20', label: 'Not filled', glyph: X },
  open: { cell: 'bg-primary-500/25 ring-1 ring-inset ring-primary-500/50', label: 'Still open', glyph: null },
  none: { cell: 'bg-border/60', label: 'Nothing due', glyph: null },
  noExhibition: { cell: 'text-text-light', label: 'No exhibition', glyph: Minus },
};

// Every day is a circle so the grid reads as one set. Filled, partly filled and missed days are soft
// discs with a tick, dash or cross; open days are a primary-tinted ring; days with nothing due are a faint ring.
export const DAY_DISC: Record<DayState, string> = {
  done: DAY_LOOK.done.cell,
  partial: DAY_LOOK.partial.cell,
  missed: DAY_LOOK.missed.cell,
  open: 'rounded-full border-2 border-primary-500/60 bg-primary-500/5 text-primary-600 dark:text-primary-300',
  none: 'rounded-full border border-border/70 text-text-light',
  // Between exhibitions, for someone who only has exhibition checklists: a dash, not a ring.
  noExhibition: 'text-text-light',
};

export const LATE_DISC = 'rounded-full bg-status-progress/15 text-late dark:bg-status-progress/25';
const LATE_LOOK = { disc: LATE_DISC, label: 'Filled late', glyph: Clock3 };

type DayLook = { disc: string; label: string; glyph: LucideIcon | null };

/** How a day reads in the grid: a finished day with a late one in it says so, and a day begun but not finished does too. */
export const dayLookOf = (cell: Pick<DayCell, 'state' | 'late' | 'started' | 'done'>): DayLook => {
  if (cell.state === 'done' && cell.late) return LATE_LOOK;
  const look = { disc: DAY_DISC[cell.state], label: DAY_LOOK[cell.state].label, glyph: DAY_LOOK[cell.state].glyph };
  return cell.state === 'open' && (cell.started || cell.done > 0) ? { ...look, label: 'Started, still open' } : look;
};

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const weekdayOf = (ymd: string) => WEEKDAY[new Date(`${ymd}T00:00:00.000Z`).getUTCDay()];
/** "Fri 11 Dec" */
export const fullDayOf = (ymd: string) => `${weekdayOf(ymd)} ${dayMonthOf(ymd)}`;
export const dayMonthOf = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  return `${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`;
};

export const clockOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

export const deadlineLabel = (iso: string, now: number) => {
  const ms = new Date(iso).getTime();
  if (ms <= now) return `Closed ${clockOf(iso)}`;
  const mins = Math.round((ms - now) / 60_000);
  if (mins < 60) return `Closes in ${mins} min`;
  return `Closes ${clockOf(iso)}`;
};

export const remindedRecently = (iso: string | null, now: number) => !!iso && now - new Date(iso).getTime() < 30 * 60_000;

export const agoLabel = (iso: string, now: number) => {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ago`;
};

export const levelOfDetail = (d: PersonAttentionDetail): AttentionLevel | null => {
  const red = d.runs.some((r) => r.state === 'missed' || r.closingSoon) || d.tickets.some((t) => t.isOverdue) || d.delegations.some((t) => t.overdue);
  if (red) return 'red';
  const orange = d.runs.some((r) => r.state === 'not_started' || r.state === 'to_submit' || r.state === 'sent_back');
  return orange ? 'orange' : null;
};

export const whatsAppLink = (phone: string, text: string) => {
  const digits = phone.replace(/[^0-9]/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
};

export const pctText = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Math.round(v)}%`);

export const scoreTone = (v: number | null | undefined) =>
  v === null || v === undefined ? 'text-text-muted' : v >= GOOD_FROM ? 'text-vivid-green-text' : v >= FAIR_FROM ? 'text-gold-deep dark:text-gold' : 'text-vivid-red-text';

export const scoreBar = (v: number | null | undefined) =>
  v === null || v === undefined ? 'bg-border' : v >= GOOD_FROM ? 'bg-vivid-green' : v >= FAIR_FROM ? 'bg-gold' : 'bg-vivid-red';
