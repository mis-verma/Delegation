import { ClipboardCheck, Eye, Layers, Repeat, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../../../components/iconChip';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import type { SubmissionPersonRole } from '../../../api/checklistReports';
import { RECURRENCE_LABEL } from '../../checklist/recurrenceRegistry';

export type BadgeTone = 'good' | 'info' | 'warn' | 'bad' | 'muted' | 'plain';

const TONE: Record<BadgeTone, string> = {
  good: 'bg-success-strong',
  info: 'bg-priority-medium',
  warn: 'bg-status-verify',
  bad: 'bg-alert',
  muted: 'bg-solid-muted',
  plain: 'bg-coral-500',
};

/** The app's one badge in the tones the Reports area needs. A plain one without an icon is only its words. */
export const ReportBadge = ({ tone, icon, label, className }: { tone: BadgeTone; icon?: LucideIcon; label: string; className?: string }) => (
  <IconChip icon={icon} tone={icon || tone !== 'plain' ? TONE[tone] : undefined} label={label} className={cn('shrink-0', className)} />
);

/** Each schedule gets its own colour, so a long mixed list reads as daily, weekly and monthly at a glance. */
const FREQUENCY_TONE: Record<ChecklistRecurrence, string> = {
  DAILY: 'bg-priority-medium',
  TWICE_WEEKLY: 'bg-solid-checklist',
  WEEKLY: 'bg-solid-checklist',
  TWICE_MONTHLY: 'bg-gold-deep',
  MONTHLY: 'bg-gold-deep',
  QUARTERLY: 'bg-solid-delegation',
  YEARLY: 'bg-solid-delegation',
  ONE_TIME: 'bg-solid-muted',
};

export const FrequencyBadge = ({ recurrence, suffix, className }: { recurrence: ChecklistRecurrence; suffix?: string; className?: string }) => (
  <IconChip
    icon={Repeat}
    tone={FREQUENCY_TONE[recurrence] ?? FREQUENCY_TONE.ONE_TIME}
    label={<>{RECURRENCE_LABEL[recurrence] ?? recurrence}{suffix && <span className="pl-1.5 text-text-muted">{suffix}</span>}</>}
    className={cn('shrink-0', className)}
  />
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
