import type { TatState } from '../../lib/tat';
import { IconChip } from '../iconChip';
import { TAT_LOOK } from '../tatChip/tatLook';

/** The deadline state at the end of a work card. */
export const TatText = ({ state }: { state: TatState }) => {
  if (state === 'none') return null;
  const { icon, label, tone, hint } = TAT_LOOK[state];
  return <IconChip disc icon={icon} tone={tone} label={label} title={hint} className="ml-auto shrink-0" />;
};
