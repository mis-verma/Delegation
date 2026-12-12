import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'good' | 'info' | 'warn' | 'bad' | 'muted' | 'plain';

const TONE: Record<BadgeTone, string> = {
  good: 'border-success/40 bg-success/10 text-success-strong dark:text-success',
  info: 'border-vivid-blue/35 bg-vivid-blue/10 text-vivid-blue-text',
  warn: 'border-warning/40 bg-warning/10 text-warning',
  bad: 'border-danger/40 bg-danger/10 text-danger',
  muted: 'border-text-muted/35 bg-text-muted/10 text-text-secondary',
  plain: 'border-border bg-surface text-text-secondary',
};

/** One badge shape for the whole Reports area: same height, icon size and weight; only the colour changes. */
export const ReportBadge = ({ tone, icon: Icon, label, className }: { tone: BadgeTone; icon?: LucideIcon; label: string; className?: string }) => (
  <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 t-meta font-display font-bold leading-none whitespace-nowrap', TONE[tone], className)}>
    {Icon && <Icon className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
    {label}
  </span>
);

const barTone = (pct: number) => (pct >= 90 ? 'bg-success' : pct >= 70 ? 'bg-warning' : 'bg-danger');

/** A thin bar under a percentage, so a column of scores reads at a glance. */
export const ComplianceBar = ({ pct, className }: { pct: number; className?: string }) => (
  <span className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-border/70', className)} aria-hidden="true">
    <span className={cn('block h-full rounded-full', barTone(pct))} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </span>
);
