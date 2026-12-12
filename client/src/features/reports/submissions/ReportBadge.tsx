import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL } from '../../checklist/recurrenceRegistry';

export type BadgeTone = 'good' | 'info' | 'warn' | 'bad' | 'muted' | 'plain';

const TONE: Record<BadgeTone, string> = {
  good: 'bg-success/10 text-success-strong ring-success/30 dark:bg-success/15 dark:text-success',
  info: 'bg-vivid-blue/10 text-vivid-blue-text ring-vivid-blue/25 dark:bg-vivid-blue/15',
  warn: 'bg-warning/10 text-warning ring-warning/30 dark:bg-warning/15',
  bad: 'bg-danger/10 text-danger ring-danger/30 dark:bg-danger/15',
  muted: 'bg-text-muted/10 text-text-secondary ring-text-muted/25',
  plain: 'bg-surface text-text-secondary ring-border',
};

const DOT: Record<BadgeTone, string> = {
  good: 'bg-success',
  info: 'bg-vivid-blue',
  warn: 'bg-warning',
  bad: 'bg-danger',
  muted: 'bg-text-muted',
  plain: 'bg-text-light',
};

const SHAPE = 'inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 t-meta font-display font-semibold leading-none whitespace-nowrap ring-1 ring-inset';

/** One badge shape for the whole Reports area: same height, corner and weight; only the colour changes. */
export const ReportBadge = ({ tone, icon: Icon, label, dot = false, className }: { tone: BadgeTone; icon?: LucideIcon; label: string; dot?: boolean; className?: string }) => (
  <span className={cn(SHAPE, TONE[tone], className)}>
    {dot && <span className={cn('size-1.5 shrink-0 rounded-full', DOT[tone])} aria-hidden="true" />}
    {Icon && <Icon className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
    {label}
  </span>
);

/** Each schedule gets its own colour, so a long mixed list reads as daily, weekly and monthly at a glance. */
const FREQUENCY_TONE: Record<ChecklistRecurrence, string> = {
  DAILY: 'bg-vivid-blue/10 text-vivid-blue-text ring-vivid-blue/25 dark:bg-vivid-blue/15',
  TWICE_WEEKLY: 'bg-sky-brand/10 text-sky-brand-text ring-sky-brand/25 dark:bg-sky-brand/25',
  WEEKLY: 'bg-sky-brand/10 text-sky-brand-text ring-sky-brand/25 dark:bg-sky-brand/25',
  TWICE_MONTHLY: 'bg-gold/15 text-gold-deep ring-gold/40 dark:text-gold',
  MONTHLY: 'bg-gold/15 text-gold-deep ring-gold/40 dark:text-gold',
  QUARTERLY: 'bg-vivid-sky/10 text-vivid-sky-text ring-vivid-sky/30 dark:bg-vivid-sky/15',
  YEARLY: 'bg-vivid-sky/10 text-vivid-sky-text ring-vivid-sky/30 dark:bg-vivid-sky/15',
  ONE_TIME: 'bg-text-muted/10 text-text-secondary ring-text-muted/25',
};

export const FrequencyBadge = ({ recurrence, suffix, className }: { recurrence: ChecklistRecurrence; suffix?: string; className?: string }) => (
  <span className={cn(SHAPE, FREQUENCY_TONE[recurrence] ?? FREQUENCY_TONE.ONE_TIME, className)}>
    {RECURRENCE_LABEL[recurrence] ?? recurrence}
    {suffix && <span className="font-medium opacity-80">{suffix}</span>}
  </span>
);

const barTone = (pct: number) => (pct >= 90 ? 'bg-success' : pct >= 70 ? 'bg-warning' : 'bg-danger');

/** A thin bar under a percentage, so a column of scores reads at a glance. */
export const ComplianceBar = ({ pct, className }: { pct: number; className?: string }) => (
  <span className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-border/70', className)} aria-hidden="true">
    <span className={cn('block h-full rounded-full', barTone(pct))} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </span>
);
