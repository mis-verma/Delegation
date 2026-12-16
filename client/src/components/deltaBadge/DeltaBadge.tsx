import { cn } from '@/lib/utils';
import { ARROW_ICON, VERDICT_TEXT, signOf, verdictOf } from '../../features/admin/analytics/analyticsDisplay';
import type { Delta } from '../../lib/percent';

/** A small "+3%"/"-2%" badge with a trend arrow, colored good/bad. Used wherever a figure is compared to an earlier period. */
export const DeltaBadge = ({ delta, lowerIsBetter = false }: { delta: Delta | null; lowerIsBetter?: boolean }) => {
  if (!delta) return null;
  const sign = signOf(delta.value);
  const Icon = ARROW_ICON[sign];
  const text = `${sign === 'up' ? '+' : ''}${delta.value}${delta.unit}`;
  return (
    <span className={cn('inline-flex items-center gap-1 t-meta font-display font-semibold tabular-nums', VERDICT_TEXT[verdictOf(sign, lowerIsBetter)])}>
      <Icon size={12} strokeWidth={2.5} aria-hidden="true" />
      {text}
    </span>
  );
};
