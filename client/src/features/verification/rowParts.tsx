import { Check, Clock3, CornerUpLeft } from 'lucide-react';
import { Button } from '../../components';
import { cn } from '@/lib/utils';

export const ROW_SURFACE = 'relative flex flex-col gap-2.5 p-3 sm:p-4 rounded-xl border bg-surface transition-[border-color,background-color] duration-150';
export const ROW_TITLE = 't-card font-display text-text leading-snug line-clamp-2';
export const ROW_META = 'flex flex-wrap items-center gap-x-2 gap-y-0.5 t-meta font-display text-text-muted';
export const ROW_LINK = 'inline-flex h-8 pointer-coarse:h-11 w-fit items-center gap-1 rounded-md t-meta font-display font-semibold text-primary-600 dark:text-primary-300 cursor-pointer outline-none transition-colors duration-150 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40';

export const BACK_BUTTON = 'inline-flex h-11 items-center gap-1.5 rounded-full border border-border/60 bg-surface px-3.5 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 ease-out cursor-pointer hover:border-border-hover hover:text-text active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:h-9';

export const WaitingTag = ({ label, title, tone = 'normal' }: { label: string; title: string; tone?: 'normal' | 'slow' | 'late' }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center gap-1 t-meta font-display font-semibold tabular-nums',
      tone === 'late' ? 'text-danger' : tone === 'slow' ? 'text-warning' : 'text-text-muted',
    )}
    title={title}
  >
    <Clock3 className="size-3" aria-hidden="true" />
    <span className="sr-only">{title}</span>
    <span aria-hidden="true">{label}</span>
  </span>
);

export const DecisionButtons = ({ onSendBack, onApprove, approveLabel = 'Approve', className }: { onSendBack: () => void; onApprove: () => void; approveLabel?: string; className?: string }) => (
  <div className={cn('flex flex-wrap items-center justify-end gap-2', className)}>
    <Button
      size="sm"
      variant="outline"
      className="h-11 px-4 t-meta border-danger/30 text-danger hover:bg-danger/10 hover:border-danger/50 hover:text-danger"
      onClick={onSendBack}
    >
      <CornerUpLeft size={14} aria-hidden />
      Send back
    </Button>
    <Button size="sm" className="h-11 px-4 t-meta bg-success-strong text-white hover:bg-success-strong/90 hover:text-white" onClick={onApprove}>
      <Check size={14} aria-hidden />
      {approveLabel}
    </Button>
  </div>
);
