import { useState, type ReactNode, type TransitionEvent } from 'react';
import { cn } from '@/lib/utils';

interface CollapseProps {
  open: boolean;
  /** Keeps the content out of the page until it is first wanted, and takes it out again once it has closed. */
  lazy?: boolean;
  id?: string;
  className?: string;
  innerClassName?: string;
  children: ReactNode;
}

/** Details that open under their row: the room grows, the content sharpens into view and what is below slides down. */
export const Collapse = ({ open, lazy = false, id, className, innerClassName, children }: CollapseProps) => {
  const [settledOpen, setSettledOpen] = useState(open);
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  const clipped = !open || !settledOpen;

  const onTransitionEnd = (e: TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    setSettledOpen(open);
    setPresent(open);
  };

  return (
    <div id={id} inert={!open} data-open={open} onTransitionEnd={onTransitionEnd} className={cn('fold', className)}>
      {/* Positioned, so it also clips the `sr-only` labels inside: they would otherwise keep the page as tall as when this was open. */}
      <div className={cn('relative min-h-0', clipped && 'overflow-hidden', innerClassName)}>{(!lazy || present) && children}</div>
    </div>
  );
};
