import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../button';
import { cn } from '@/lib/utils';

interface PeriodStepperProps {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  todayLabel?: string;
  onToday?: () => void;
  prevLabel?: string;
  nextLabel?: string;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  /** On phones the way back to today sits under the period's name instead of taking a place in the row. */
  compact?: boolean;
  className?: string;
}

export const PeriodStepper = ({ label, onPrev, onNext, todayLabel, onToday, prevLabel = 'Previous', nextLabel = 'Next', prevDisabled, nextDisabled, compact = false, className }: PeriodStepperProps) => (
  <div className={cn('flex items-center gap-2 flex-wrap', className)}>
    <Button variant="outline" size="sm" className="size-11 sm:size-8 px-0" onClick={onPrev} disabled={prevDisabled} aria-label={prevLabel}>
      <ChevronLeft size={16} />
    </Button>
    {compact && todayLabel && onToday ? (
      <button
        type="button"
        onClick={onToday}
        aria-label={`${label}. Go to ${todayLabel.toLowerCase()}`}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-lg text-sm font-display font-semibold leading-tight text-text tabular-nums outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:hidden"
      >
        {label}
        <span className="t-meta font-semibold text-primary-700 dark:text-primary-300">{todayLabel}</span>
      </button>
    ) : null}
    <span className={cn('min-w-0 flex-1 text-center text-sm font-display font-semibold text-text tabular-nums sm:flex-none sm:min-w-36', compact && onToday && 'max-sm:hidden')}>{label}</span>
    <Button variant="outline" size="sm" className="size-11 sm:size-8 px-0" onClick={onNext} disabled={nextDisabled} aria-label={nextLabel}>
      <ChevronRight size={16} />
    </Button>
    {todayLabel && onToday && (
      <Button variant="ghost" size="sm" className={cn(compact && 'max-sm:hidden')} onClick={onToday}>{todayLabel}</Button>
    )}
  </div>
);
