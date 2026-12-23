import type { ReactNode } from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

/** One line of a pick-several list inside a dialog. */
export const TickRow = ({ checked, mixed = false, onChange, className, children }: {
  checked: boolean; mixed?: boolean; onChange: () => void; className?: string; children: ReactNode;
}) => {
  const Mark = mixed ? Minus : Check;
  const on = checked || mixed;
  return (
    <label
      className={cn(
        'relative flex min-h-11 cursor-pointer touch-manipulation items-center gap-3 px-3 py-2 transition-colors duration-150 ease-out pointer-fine:hover:bg-surface-hover/60 has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-primary-500/40',
        checked && 'bg-primary-500/5',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        ref={(node) => { if (node) node.indeterminate = mixed; }}
        onChange={onChange}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ease-out', on ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover text-transparent')}
      >
        <Mark size={12} className={cn('transition-transform duration-150 ease-out motion-reduce:transition-none', on ? 'scale-100' : 'scale-50')} />
      </span>
      {children}
    </label>
  );
};
