import { cn } from '@/lib/utils';
import { MONTH_SHORT } from './holidayDates';

export type DateBadgeTone = 'accent' | 'success' | 'plain' | 'muted';

const BOX: Record<DateBadgeTone, string> = {
  accent: 'border-primary-500/40 bg-primary-500/10',
  success: 'border-success/40 bg-success/10',
  plain: 'border-border bg-surface',
  muted: 'border-border/60 bg-surface-hover',
};

const MONTH_TEXT: Record<DateBadgeTone, string> = {
  accent: 'text-primary-700 dark:text-primary-300',
  success: 'text-success',
  plain: 'text-text-secondary',
  muted: 'text-text-muted',
};

export const DateBadge = ({ date, tone, past }: { date: Date; tone: DateBadgeTone; past: boolean }) => (
  <div aria-hidden className={cn('flex size-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border leading-none', BOX[tone])}>
    <span className={cn('t-meta font-display font-semibold', MONTH_TEXT[tone])}>{MONTH_SHORT.format(date)}</span>
    <span className={cn('text-xl font-display font-bold tabular-nums', past ? 'text-text-muted' : 'text-text')}>{date.getUTCDate()}</span>
  </div>
);
