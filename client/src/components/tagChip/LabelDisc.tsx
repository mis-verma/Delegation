import { createElement } from 'react';
import { cn } from '@/lib/utils';
import { labelDotClass } from '../../lib/labelColors';
import { labelIconOf } from '../../lib/labelIcons';
import type { Tag } from '../../api/tags';

export type LabelLook = Pick<Tag, 'name' | 'color' | 'icon'>;

/** A label's own icon on its own colour: the round mark it carries everywhere. */
export const LabelDisc = ({ tag, className }: { tag: LabelLook; className?: string }) => (
  <span aria-hidden="true" className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white transition-colors duration-150', labelDotClass(tag), className)}>
    {createElement(labelIconOf(tag), { className: 'size-3/5' })}
  </span>
);
