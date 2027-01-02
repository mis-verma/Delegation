import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../button';

/** Lets go of everything that narrows a list, in one press. It sits beside the filter button and shows only while a filter is on. */
export const ClearFilters = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <Button
    variant="secondary"
    size="sm"
    onClick={onClick}
    aria-label="Clear all filters"
    className={cn('shrink-0 gap-1 border border-border bg-surface font-display font-semibold pointer-coarse:h-11', className)}
  >
    <X size={16} aria-hidden />
    Clear
  </Button>
);
