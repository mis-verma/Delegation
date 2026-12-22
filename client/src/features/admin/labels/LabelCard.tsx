import { memo, type ReactNode } from 'react';
import { ClipboardList, TicketCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LabelStatus, LabelTile, SelectBox, type LabelItemProps } from './labelParts';
import { itemShell } from './labelUsage';

const Figure = ({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) => (
  <span className="flex min-w-0 items-center gap-1.5 rounded-lg bg-surface-hover/60 px-2 py-1.5" title={`${value} ${label.toLowerCase()}`}>
    <Icon size={14} strokeWidth={2.25} aria-hidden className="shrink-0 text-text-muted" />
    <span className={cn('t-card font-display font-bold tabular-nums', value > 0 ? 'text-text' : 'text-text-light')}>{value.toLocaleString('en-IN')}</span>
    <span className="t-meta font-display text-text-muted max-sm:sr-only">{label}</span>
  </span>
);

export const LabelCard = memo(({ tag, selected, selectable, duplicate, onToggle }: LabelItemProps) => {
  const body: ReactNode = (
    <>
      <span className="flex items-start justify-between gap-2">
        <LabelTile tag={tag} size="lg" />
        {selectable && <SelectBox selected={selected} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <span className="line-clamp-2 break-words t-card font-display font-bold text-text">{tag.name}</span>
        <LabelStatus tag={tag} duplicate={duplicate} />
      </span>
      <span className="grid grid-cols-2 gap-1.5">
        <Figure icon={TicketCheck} label="Tickets" value={tag.tickets} />
        <Figure icon={ClipboardList} label="Delegations" value={tag.tasks} />
      </span>
    </>
  );
  const frame = cn(
    'flex h-full flex-col gap-2 rounded-2xl border p-3 sm:gap-3 sm:p-4',
    selected ? 'border-primary-500' : 'border-border/60 bg-surface',
    selectable && !selected && 'hover:border-border-hover',
    itemShell(selectable, selected),
  );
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
LabelCard.displayName = 'LabelCard';
