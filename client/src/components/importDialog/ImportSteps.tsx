import { cn } from '@/lib/utils';

interface ImportStepsProps {
  steps: readonly string[];
  /** The step being worked on; the number of steps once all are done. */
  current: number;
}

/** Where someone is in an import: one bar per step, filled up to the current one. */
export const ImportSteps = ({ steps, current }: ImportStepsProps) => (
  <ol aria-label="Steps" className="grid auto-cols-fr grid-flow-col gap-2">
    {steps.map((step, i) => (
      <li key={step} aria-current={i === current ? 'step' : undefined} className="flex flex-col gap-1.5">
        <span className="h-1 overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
          <span className={cn('block h-full origin-left rounded-full bg-primary-600 transition-transform duration-200 ease-out dark:bg-primary-400', i <= current ? 'scale-x-100' : 'scale-x-0')} />
        </span>
        <span className={cn('t-meta font-display transition-colors duration-200', i === current ? 'font-bold text-text' : 'font-medium text-text-muted')}>
          {i + 1}. {step}
        </span>
      </li>
    ))}
  </ol>
);
