import { cn } from '@/lib/utils';
import { labelDotClass } from '../../lib/labelColors';
import { labelIconOf } from '../../lib/labelIcons';
import { IconChip } from '../iconChip';
import type { LabelLook } from './LabelDisc';
import type { Tag } from '../../api/tags';

interface TagChipProps {
  tag: LabelLook;
  className?: string;
  /** A label is only worth showing with its name: an icon alone reads as a blank tag. Pass false only where space is truly short. */
  showLabelOnMobile?: boolean;
}

export const TagChip = ({ tag, className, showLabelOnMobile = true }: TagChipProps) => (
  <IconChip
    disc
    icon={labelIconOf(tag)}
    tone={labelDotClass(tag)}
    label={tag.name}
    className={cn('max-w-40', className)}
    iconOnlyOnMobile={!showLabelOnMobile}
    title={`Label: ${tag.name}`}
  />
);

/** The first labels of a card, then how many more there are. */
export const TagChips = ({ tags, max = 1 }: { tags: readonly Tag[] | undefined; max?: number }) => {
  if (!tags?.length) return null;
  const rest = tags.slice(max);
  return (
    <>
      {tags.slice(0, max).map((tag) => <TagChip key={tag.id} tag={tag} />)}
      {rest.length > 0 && (
        <span className="t-meta font-semibold tabular-nums text-text-muted" title={rest.map((tag) => tag.name).join(', ')}>+{rest.length}</span>
      )}
    </>
  );
};
