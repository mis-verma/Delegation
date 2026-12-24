import { memo } from 'react';
import { cn } from '@/lib/utils';
import { LabelCounts, LabelMark, TwoSpellings } from './labelParts';
import { itemButtonProps, type LabelItemProps } from './labelItem';

export const LabelCard = memo((props: LabelItemProps) => {
  const { tag, selected, duplicate } = props;
  return (
    <li className="min-w-0">
      <button
        {...itemButtonProps(props)}
        className={cn(
          'flex h-full min-h-13 w-full cursor-pointer items-center gap-2 rounded-xl border p-2 text-left outline-none transition-[background-color,border-color,scale] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40',
          selected ? 'border-primary-500 bg-primary-500/5 dark:bg-primary-500/10' : 'border-border/60 bg-surface hover:border-border-hover',
        )}
      >
        <LabelMark tag={tag} selected={selected} className="size-8" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 break-words text-sm font-semibold leading-tight text-text">{tag.name}</span>
          <span className="flex flex-wrap items-center gap-x-2">
            <LabelCounts tag={tag} />
            {duplicate && <TwoSpellings />}
          </span>
        </span>
      </button>
    </li>
  );
});
LabelCard.displayName = 'LabelCard';
