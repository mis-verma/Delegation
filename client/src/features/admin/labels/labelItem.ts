import type { TagUsage } from '../../../api/tags';
import { usageText } from './labelUsage';

export interface LabelItemProps {
  tag: TagUsage;
  selected: boolean;
  /** While labels are being picked for deleting, a tap ticks one instead of opening it. */
  selecting: boolean;
  duplicate: boolean;
  onToggle: (id: string) => void;
  onOpen: (tag: TagUsage) => void;
}

export const itemButtonProps = ({ tag, selected, selecting, onToggle, onOpen }: LabelItemProps) => ({
  type: 'button' as const,
  ...(selecting ? { role: 'checkbox', 'aria-checked': selected } : {}),
  'aria-label': `${tag.name}, ${usageText(tag)}`,
  onClick: () => (selecting ? onToggle(tag.id) : onOpen(tag)),
});
