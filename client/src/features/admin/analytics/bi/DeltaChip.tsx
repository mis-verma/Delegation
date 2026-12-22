import { cn } from '@/lib/utils';
import { ARROW_ICON, signOf, VERDICT_TEXT, verdictOf } from '../analyticsDisplay';

/** The change on the period before as plain coloured words, so it reads as a note under the figure, not a second badge. */
export const DeltaChip = ({ delta }: { delta: number | null }) => {
  if (delta === null) return null;
  const sign = signOf(delta);
  const Icon = ARROW_ICON[sign];
  return (
    <span className={cn('inline-flex items-center gap-0.5 t-meta font-display font-semibold tabular-nums', VERDICT_TEXT[verdictOf(sign)])} title="Compared with the period before">
      <Icon size={14} aria-hidden="true" />
      {sign === 'flat' ? 'No change' : `${Math.abs(delta)} pts`}
    </span>
  );
};
