import { cn } from '@/lib/utils';
import type { TatResult } from '../../lib/tat';
import { TAT_LOOK } from './tatLook';

interface TatChipProps {
  tat: TatResult;
  className?: string;
  /** Shorter wording for dense rows. */
  compact?: boolean;
  /** Hides the chip when there is nothing useful to say. */
  hideNone?: boolean;
}

const suffix = ({ state, daysOver }: TatResult) => {
  if ((state === 'late' || state === 'done_late') && daysOver > 0) return ` ${daysOver}d`;
  return '';
};

export const TatChip = ({ tat, className, compact = false, hideNone = false }: TatChipProps) => {
  if (hideNone && tat.state === 'none') return null;
  const look = TAT_LOOK[tat.state];
  const Icon = look.icon;
  const text = `${compact ? look.short : look.label}${suffix(tat)}`;
  return (
    <span
      title={look.hint}
      className={cn('inline-flex h-6 min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 t-meta font-display font-semibold leading-none', look.box, className)}
    >
      <Icon className="size-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <span className="truncate">{text}</span>
    </span>
  );
};
