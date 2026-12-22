import { cn } from '@/lib/utils';
import { IconChip } from '../iconChip';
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
  const text = `${compact ? look.short : look.label}${suffix(tat)}`;
  return <IconChip disc icon={look.icon} tone={look.tone} label={text} title={look.hint} className={cn('shrink-0', className)} />;
};
