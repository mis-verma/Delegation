import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

const BASE =
  'inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 sm:pointer-coarse:min-h-11 px-3 rounded-lg border text-sm font-medium cursor-pointer ' +
  'transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-[0.97] outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 disabled:cursor-not-allowed';

const ON: Record<NonNullable<ToggleChipProps['tone']>, string> = {
  primary: 'border-transparent bg-primary-700 text-white hover:bg-primary-800 dark:bg-primary-600 dark:hover:bg-primary-700',
  good: 'border-transparent bg-success-strong text-white hover:bg-success-strong/90',
  danger: 'border-transparent bg-alert text-white hover:bg-alert/90',
  info: 'border-transparent bg-vivid-blue text-white hover:bg-vivid-blue/90',
};

interface ToggleChipProps {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  /** `danger` and `info` fill solid red / blue when on, for flags such as Critical and N/A. */
  tone?: 'primary' | 'good' | 'danger' | 'info';
  disabled?: boolean;
  className?: string;
}

export const ToggleChip = ({ on, onClick, children, tone = 'primary', disabled, className }: ToggleChipProps) => (
  <button
    type="button"
    aria-pressed={on}
    disabled={disabled}
    onClick={onClick}
    className={cn(
      BASE,
      on
        ? ON[tone]
        : 'border-border/60 bg-surface text-text-secondary hover:border-border-hover hover:text-text',
      className,
    )}
  >
    {children}
  </button>
);

export const AddChip = ({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={cn(BASE, 'border-dashed border-border text-text-secondary hover:border-primary-400 hover:text-primary-700 dark:hover:text-primary-300')}
  >
    <Plus size={14} aria-hidden />
    {children}
  </button>
);
