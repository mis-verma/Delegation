import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { LabelNameChip, LabelStatus, SelectBox, type LabelItemProps } from './labelParts';
import { LIST_COLS, isUnused, itemShell, usageText } from './labelUsage';

const Count = ({ value }: { value: number }) => (
  <span className={cn(LIST_COLS.count, 't-card font-display font-semibold tabular-nums', value > 0 ? 'text-text' : 'text-text-light')}>
    {value.toLocaleString('en-IN')}
  </span>
);

export const LabelRow = memo(({ tag, selected, selectable, duplicate, onToggle }: LabelItemProps) => {
  const unused = isUnused(tag);
  const body: ReactNode = (
    <>
      {selectable && <SelectBox selected={selected} />}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="flex"><LabelNameChip tag={tag} /></span>
        <span className={cn('t-meta font-display sm:hidden', unused ? 'text-text-muted' : 'text-text-secondary')}>{usageText(tag)}</span>
      </span>
      <Count value={tag.tickets} />
      <Count value={tag.tasks} />
      <span className={LIST_COLS.status}><LabelStatus tag={tag} duplicate={duplicate} /></span>
      <span className="flex shrink-0 sm:hidden">
        {(duplicate || unused) && <LabelStatus tag={tag} duplicate={duplicate} />}
      </span>
    </>
  );
  const frame = cn('flex min-h-14 items-center gap-3 px-3 py-2 sm:min-h-12 sm:px-4', selectable && !selected && 'hover:bg-surface-hover', itemShell(selectable, selected));
  return (
    <li>
      {selectable ? (
        <button type="button" role="checkbox" aria-checked={selected} aria-label={tag.name} onClick={() => onToggle(tag.id)} className={frame}>
          {body}
        </button>
      ) : (
        <div className={frame}>{body}</div>
      )}
    </li>
  );
});
LabelRow.displayName = 'LabelRow';
