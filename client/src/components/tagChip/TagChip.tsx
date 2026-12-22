import { Tag as TagIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { labelDotClass } from '../../lib/labelColors';
import { IconChip } from '../iconChip';
import type { Tag } from '../../api/tags';

interface TagChipProps {
  tag: Tag;
  className?: string;
  /** A label is only worth showing with its name: an icon alone reads as a blank tag. Pass false only where space is truly short. */
  showLabelOnMobile?: boolean;
}

export const TagChip = ({ tag, className, showLabelOnMobile = true }: TagChipProps) => (
  <IconChip
    disc
    icon={TagIcon}
    tone={labelDotClass(tag)}
    label={tag.name}
    className={cn('max-w-40', className)}
    iconOnlyOnMobile={!showLabelOnMobile}
    title={`Label: ${tag.name}`}
  />
);
