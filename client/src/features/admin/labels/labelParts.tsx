import { Check, Merge } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LabelDisc } from '../../../components';
import type { TagUsage } from '../../../api/tags';
import { USAGE_KINDS, isUnused } from './labelUsage';

export const SelectBox = ({ selected, mixed = false }: { selected: boolean; mixed?: boolean }) => (
  <span
    aria-hidden
    className={cn(
      'flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-150',
      selected || mixed ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover bg-surface',
    )}
  >
    {selected && <Check className="size-3" />}
    {!selected && mixed && <span className="h-0.5 w-2.5 rounded-full bg-white" />}
  </span>
);

/** The label's icon. A tick flips in over it when the label is picked, so nothing moves. */
export const LabelMark = ({ tag, selected, className }: { tag: TagUsage; selected: boolean; className?: string }) => (
  <span className={cn('relative flex shrink-0', className)}>
    <LabelDisc tag={tag} className="size-full" />
    <span
      aria-hidden
      className={cn(
        'absolute inset-0 flex items-center justify-center rounded-full bg-primary-600 text-white transition-[opacity,scale] duration-150 ease-out motion-reduce:transition-none',
        selected ? 'scale-100 opacity-100' : 'scale-75 opacity-0',
      )}
    >
      <Check className="size-4" />
    </span>
  </span>
);

/** Tiny counts per kind; a kind with none is left out. */
export const LabelCounts = ({ tag }: { tag: TagUsage }) => {
  if (isUnused(tag)) return <span className="t-meta text-text-muted">Not used</span>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 t-meta tabular-nums text-text-secondary">
      {USAGE_KINDS.map(({ key, icon: Icon, heading }) => tag[key] > 0 && (
        <span key={key} title={heading} className="flex items-center gap-1">
          <Icon className="size-3 text-text-muted" aria-hidden />
          {tag[key].toLocaleString('en-IN')}
        </span>
      ))}
    </span>
  );
};

export const TwoSpellings = () => (
  <span title="Spelled more than one way" className="flex text-danger">
    <Merge className="size-3.5" aria-hidden />
    <span className="sr-only">Spelled more than one way</span>
  </span>
);
