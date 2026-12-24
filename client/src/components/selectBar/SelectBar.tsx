import type { ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { STICKY_BAR } from './stickyBar';

interface SelectBarProps {
  label: string;
  count: number;
  allShown: boolean;
  busy?: boolean;
  onToggleAll: () => void;
  onClose: () => void;
  /** Phones put the buttons in this many columns; without it, in one row. */
  columns?: 2;
  /** What can be done to the picked items. */
  children: ReactNode;
}

/** The actions for the items being picked on a page. */
export const SelectBar = ({ label, count, allShown, busy = false, onToggleAll, onClose, columns, children }: SelectBarProps) => (
  <div role="region" aria-label={label} className={STICKY_BAR}>
    <span className="t-card font-display font-bold tabular-nums text-text max-sm:flex-1" aria-live="polite">{count ? `${count} picked` : 'Tap to pick'}</span>
    <Button type="button" variant="ghost" size="sm" onClick={onToggleAll} className="pointer-coarse:h-11">{allShown ? 'Clear all' : 'Pick all'}</Button>
    <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy} aria-label="Done picking" className="-mr-2 size-9 p-0 pointer-coarse:size-11 sm:hidden">
      <X aria-hidden />
    </Button>
    <div className={cn('grid items-center gap-2 max-sm:w-full sm:ml-auto sm:flex sm:flex-wrap [&>button]:pointer-coarse:h-11', columns ? 'grid-cols-2' : 'grid-flow-col auto-cols-fr')}>
      {children}
      <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={busy} className="max-sm:hidden">
        <X aria-hidden />
        Done
      </Button>
    </div>
  </div>
);

/** The tick of a row or card. The button around it carries the name and the state. */
export const SelectMark = ({ selected }: { selected: boolean }) => (
  <span
    aria-hidden
    className={cn(
      'flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-150',
      selected ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover text-transparent',
    )}
  >
    <Check className="size-4" />
  </span>
);
