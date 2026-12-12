import { ClipboardCheck, Eye, Layers, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import type { SubmissionPersonRole } from '../../../api/checklistReports';
import { RECURRENCE_LABEL } from '../../checklist/recurrenceRegistry';

export type BadgeTone = 'good' | 'info' | 'warn' | 'bad' | 'muted' | 'plain';

/**
 * Solid fill, white text. Bright tokens that are too light for white text in dark mode drop to a
 * tint there, which blends into the dark surface and keeps the text readable.
 */
const TONE: Record<BadgeTone, string> = {
  good: 'bg-success-strong text-white',
  info: 'bg-vivid-sky text-white dark:bg-vivid-sky/45',
  warn: 'bg-warning text-white dark:bg-warning/60',
  bad: 'bg-danger text-white dark:bg-danger/60',
  muted: 'bg-text-muted text-white dark:bg-text-muted/35',
  plain: 'bg-surface text-text-secondary ring-1 ring-inset ring-border',
};

const SHAPE = 'inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 t-meta font-display font-semibold leading-none whitespace-nowrap';

/** One badge shape for the whole Reports area: same height, pill and weight; only the colour changes. */
export const ReportBadge = ({ tone, icon: Icon, label, className }: { tone: BadgeTone; icon?: LucideIcon; label: string; className?: string }) => (
  <span className={cn(SHAPE, TONE[tone], className)}>
    {Icon && <Icon className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
    {label}
  </span>
);

/** Each schedule gets its own colour, so a long mixed list reads as daily, weekly and monthly at a glance. */
const FREQUENCY_TONE: Record<ChecklistRecurrence, string> = {
  DAILY: 'bg-vivid-sky text-white dark:bg-vivid-sky/45',
  TWICE_WEEKLY: 'bg-vivid-blue text-white dark:bg-vivid-blue/60',
  WEEKLY: 'bg-vivid-blue text-white dark:bg-vivid-blue/60',
  TWICE_MONTHLY: 'bg-gold-deep text-white',
  MONTHLY: 'bg-gold-deep text-white',
  QUARTERLY: 'bg-sky-brand text-white dark:bg-sky-brand',
  YEARLY: 'bg-sky-brand text-white dark:bg-sky-brand',
  ONE_TIME: 'bg-text-muted text-white dark:bg-text-muted/35',
};

export const FrequencyBadge = ({ recurrence, suffix, className }: { recurrence: ChecklistRecurrence; suffix?: string; className?: string }) => (
  <span className={cn(SHAPE, FREQUENCY_TONE[recurrence] ?? FREQUENCY_TONE.ONE_TIME, className)}>
    {RECURRENCE_LABEL[recurrence] ?? recurrence}
    {suffix && <span className="font-medium opacity-85">{suffix}</span>}
  </span>
);

/** What a person's report covers: the runs they fill, review, or both. */
export const PersonRoleBadge = ({ role }: { role: SubmissionPersonRole | undefined }) =>
  role === 'fills' ? <ReportBadge tone="good" icon={ClipboardCheck} label="Fills" />
    : role === 'reviews' ? <ReportBadge tone="info" icon={Eye} label="Reviews" />
      : <ReportBadge tone="plain" icon={Layers} label="Fills and reviews" />;

const barTone = (pct: number) => (pct >= 90 ? 'bg-success' : pct >= 70 ? 'bg-warning' : 'bg-danger');

/** A thin bar under a percentage, so a column of scores reads at a glance. */
export const ComplianceBar = ({ pct, className }: { pct: number; className?: string }) => (
  <span className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-border/70', className)} aria-hidden="true">
    <span className={cn('block h-full rounded-full', barTone(pct))} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </span>
);
