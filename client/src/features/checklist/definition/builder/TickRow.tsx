import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One line of a pick-several list inside a dialog. */
export const TickRow = ({ checked, mixed = false, onChange, className, children }: {
  checked: boolean; mixed?: boolean; onChange: () => void; className?: string; children: ReactNode;
}) => (
  <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 transition-colors duration-150 hover:bg-surface-hover/60 has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-primary-500/40', className)}>
    <input
      type="checkbox"
      checked={checked}
      ref={(node) => { if (node) node.indeterminate = mixed; }}
      onChange={onChange}
      className="size-4 shrink-0 cursor-pointer accent-primary-600 outline-none"
    />
    {children}
  </label>
);
