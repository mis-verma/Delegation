import { Check, Merge, Tag as TagIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip, StateChip } from '../../../components';
import { labelDotClass } from '../../../lib/labelColors';
import type { TagUsage } from '../../../api/tags';
import { isUnused } from './labelUsage';

export interface LabelItemProps {
  tag: TagUsage;
  selected: boolean;
  /** Only Admins can delete, so only they get a checkbox. */
  selectable: boolean;
  duplicate: boolean;
  onToggle: (id: string) => void;
}

export const SelectBox = ({ selected, mixed = false }: { selected: boolean; mixed?: boolean }) => (
  <span
    aria-hidden
    className={cn(
      'flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-150',
      selected || mixed ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover bg-surface',
    )}
  >
    {selected && <Check size={12} strokeWidth={3.5} />}
    {!selected && mixed && <span className="h-0.5 w-2.5 rounded-full bg-white" />}
  </span>
);

export const LabelTile = ({ tag, size = 'sm' }: { tag: TagUsage; size?: 'sm' | 'lg' }) => (
  <span
    aria-hidden
    className={cn('flex shrink-0 items-center justify-center text-white', size === 'lg' ? 'size-9 rounded-xl' : 'size-7 rounded-lg', labelDotClass(tag))}
  >
    <TagIcon className={size === 'lg' ? 'size-4' : 'size-3.5'} />
  </span>
);

export const LabelStatus = ({ tag, duplicate }: { tag: TagUsage; duplicate: boolean }) => {
  if (duplicate) return <IconChip icon={Merge} tone="bg-danger" label="2 spellings" labelClassName="text-danger" />;
  const unused = isUnused(tag);
  return <StateChip active={!unused} label={unused ? 'Unused' : 'In use'} />;
};

/** The label the way it looks on a ticket. A long name wraps here, because this page is where people read it in full. */
export const LabelNameChip = ({ tag }: { tag: Pick<TagUsage, 'name' | 'color'> }) => (
  <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-border/60 bg-surface py-0.5 pl-1 pr-2.5 text-text">
    <span aria-hidden className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', labelDotClass(tag))}>
      <TagIcon className="size-3" strokeWidth={2.5} />
    </span>
    <span className="line-clamp-2 break-words t-meta font-display font-semibold leading-snug">{tag.name}</span>
  </span>
);
