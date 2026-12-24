import { memo } from 'react';
import { cn } from '@/lib/utils';
import { LabelMark, TwoSpellings } from './labelParts';
import { itemButtonProps, type LabelItemProps } from './labelItem';
import { LIST_COLS, USAGE_KINDS, isUnused, usageText } from './labelUsage';

export const LabelRow = memo((props: LabelItemProps) => {
  const { tag, selected, duplicate } = props;
  return (
    <li>
      <button
        {...itemButtonProps(props)}
        className={cn(
          'flex min-h-14 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 sm:min-h-12 sm:px-4',
          selected ? 'bg-primary-500/5 dark:bg-primary-500/10' : 'hover:bg-surface-hover',
        )}
      >
        <LabelMark tag={tag} selected={selected} className="size-8 sm:size-7" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-text">{tag.name}</span>
          <span className="t-meta text-text-muted sm:hidden">{usageText(tag)}</span>
        </span>
        {USAGE_KINDS.map(({ key }) => (
          <span key={key} className={cn(LIST_COLS.count, 'text-sm font-semibold tabular-nums', tag[key] > 0 ? 'text-text' : 'text-text-light')}>
            {tag[key].toLocaleString('en-IN')}
          </span>
        ))}
        <span className={LIST_COLS.status}>
          {duplicate
            ? <span className="t-meta font-semibold text-danger">2 spellings</span>
            : <span className="t-meta text-text-muted">{isUnused(tag) ? 'Not used' : 'In use'}</span>}
        </span>
        {duplicate && <span className="shrink-0 sm:hidden"><TwoSpellings /></span>}
      </button>
    </li>
  );
});
LabelRow.displayName = 'LabelRow';
