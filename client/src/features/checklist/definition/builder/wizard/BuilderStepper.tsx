import { AlertCircle, Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepItem {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Solid fill of the round icon. */
  tone: string;
  summary: string;
}

interface BuilderStepperProps {
  steps: readonly StepItem[];
  current: number;
  maxReached: number;
  allUnlocked: boolean;
  isStepValid: (index: number) => boolean;
  onSelect: (index: number) => void;
}

type StepState = 'current' | 'done' | 'attention' | 'locked' | 'upcoming';

const STATE_LABEL: Record<StepState, string> = {
  current: 'You are here',
  done: 'Done',
  attention: 'Needs fixing',
  locked: 'Locked until the steps before it are done',
  upcoming: 'Not started',
};

const BOX: Record<StepState, string> = {
  current: 'border-transparent bg-primary-700 text-white dark:bg-primary-600 @max-lg/steps:bg-transparent dark:@max-lg/steps:bg-transparent',
  done: 'cursor-pointer border-border/60 bg-surface text-text hover:border-border-hover',
  attention: 'cursor-pointer border-alert/50 bg-surface text-text hover:border-alert',
  locked: 'cursor-not-allowed border-border/60 bg-surface-hover/40 text-text-muted',
  upcoming: 'cursor-pointer border-border/60 bg-surface text-text hover:border-border-hover',
};

const stateOf = (index: number, { current, maxReached, allUnlocked, isStepValid, steps }: BuilderStepperProps): StepState => {
  if (index === current) return 'current';
  const reached = allUnlocked || index <= maxReached;
  if (!reached) return 'locked';
  if (!isStepValid(index)) return 'attention';
  // The last step is a check of the others, so it is never "done" before it is opened.
  return index < steps.length - 1 ? 'done' : 'upcoming';
};

const discTone = (state: StepState, tone: string) => {
  if (state === 'current') return 'bg-white/20';
  if (state === 'attention') return 'bg-alert';
  return state === 'locked' ? 'bg-text-light/50' : tone;
};

/** A phone has no room for six coloured boxes: only the open step is solid, finished ones are tinted. */
const PHONE_DISC: Record<StepState, string> = {
  current: '@max-lg/steps:bg-primary-700 dark:@max-lg/steps:bg-primary-600',
  done: '@max-lg/steps:bg-primary-500/10 @max-lg/steps:text-primary-700 dark:@max-lg/steps:bg-primary-500/20 dark:@max-lg/steps:text-primary-200',
  attention: '',
  locked: '@max-lg/steps:bg-surface-hover @max-lg/steps:text-text-light',
  upcoming: '@max-lg/steps:bg-surface-hover @max-lg/steps:text-text-secondary',
};

const Step = ({ step, index, state, onSelect }: { step: StepItem; index: number; state: StepState; onSelect: (index: number) => void }) => {
  const Icon = state === 'attention' ? AlertCircle : step.icon;
  const note = state === 'attention' ? 'Needs fixing' : state === 'locked' ? '' : step.summary;
  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      disabled={state === 'locked'}
      aria-current={state === 'current' ? 'step' : undefined}
      aria-label={`Step ${index + 1}: ${step.label}. ${STATE_LABEL[state]}`}
      title={note || undefined}
      className={cn(
        'flex h-full min-h-11 w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 outline-none transition-colors duration-200 ease-out @max-lg/steps:border-transparent @max-lg/steps:bg-transparent @lg/steps:min-h-12 @lg/steps:py-2',
        'focus-visible:ring-2 focus-visible:ring-primary-500/40 @4xl/steps:flex-row @4xl/steps:justify-start @4xl/steps:gap-2 @4xl/steps:px-2.5',
        BOX[state],
      )}
    >
      <span className={cn('relative flex size-9 shrink-0 items-center justify-center rounded-full text-white transition-colors duration-200 ease-out @lg/steps:size-7', discTone(state, step.tone), PHONE_DISC[state])} aria-hidden="true">
        <Icon className="size-4" />
        {state === 'done' && (
          <span className="absolute -bottom-1 -right-1 hidden size-4 items-center justify-center rounded-full border-2 border-surface bg-success-strong @lg/steps:flex">
            <Check className="size-2.5" />
          </span>
        )}
      </span>
      <span className="hidden min-w-0 max-w-full flex-col @lg/steps:flex @4xl/steps:text-left" aria-hidden="true">
        <span className="truncate text-sm font-display font-semibold leading-tight">{step.label}</span>
        {note && (
          <span className={cn('hidden truncate t-meta leading-tight @4xl/steps:block', state === 'current' ? 'text-white/80' : state === 'attention' ? 'font-semibold text-danger' : 'text-text-muted')}>
            {note}
          </span>
        )}
      </span>
    </button>
  );
};

/** One row of steps at every width: plain icons on phones, icon and name on tablets, plus what was filled in on desktop. */
export const BuilderStepper = (props: BuilderStepperProps) => {
  const { steps, current, onSelect } = props;
  const step = steps[current];
  return (
    <nav aria-label="Checklist builder steps" className="@container/steps flex min-w-0 flex-col gap-2">
      <ol className="grid grid-cols-6 gap-1.5 @lg/steps:gap-2">
        {steps.map((item, index) => (
          <li key={item.key} className="min-w-0">
            <Step step={item} index={index} state={stateOf(index, props)} onSelect={onSelect} />
          </li>
        ))}
      </ol>
      <p className="flex items-center justify-between gap-2 @lg/steps:hidden" aria-live="polite">
        <span key={step.key} className="view-enter t-card font-display font-bold text-text">{step.label}</span>
        <span className="t-meta tabular-nums text-text-muted">Step {current + 1} of {steps.length}</span>
      </p>
    </nav>
  );
};
