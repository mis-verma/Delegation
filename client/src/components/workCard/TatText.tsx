import { cn } from '@/lib/utils';
import type { TatState } from '../../lib/tat';
import { IconChip } from '../iconChip';
import { TAT_LOOK } from '../tatChip/tatLook';

/** The deadline state of a work card. */
export const TatText = ({ state, className }: { state: TatState; className?: string }) => {
  if (state === 'none') return null;
  const { icon, label, short, tone, hint } = TAT_LOOK[state];
  return (
    <IconChip
      disc
      icon={icon}
      tone={tone}
      label={<><span className="sm:hidden">{short}</span><span className="max-sm:hidden">{label}</span></>}
      title={hint}
      className={cn('shrink-0', className)}
    />
  );
};
