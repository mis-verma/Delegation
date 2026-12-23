import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HistoryToggleProps {
  level: 'month' | 'day';
  open: boolean;
  controls: string;
  onToggle: () => void;
  label: string;
  detail?: string;
  /** The counts on the right. */
  children?: ReactNode;
}

/** The heading that opens and closes a month or a date in the history. */
export const HistoryToggle = ({ level, open, controls, onToggle, label, detail, children }: HistoryToggleProps) => {
  const Heading = level === 'month' ? 'h3' : 'h4';
  return (
    <Heading>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-3 text-left outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 pointer-fine:hover:bg-surface-hover/60 md:px-4 [-webkit-tap-highlight-color:transparent]"
      >
        <span className={cn('min-w-0 truncate t-card font-display text-text', level === 'month' ? 'font-bold' : 'font-semibold')}>{label}</span>
        {detail && <span className="shrink-0 t-meta font-medium text-text-muted">{detail}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-3 t-meta font-display font-semibold tabular-nums">{children}</span>
        <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 text-text-muted transition-transform duration-150 ease-out motion-reduce:transition-none', open && 'rotate-180')} />
      </button>
    </Heading>
  );
};
