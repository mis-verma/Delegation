import { useState, type ReactNode } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepItem {
  label: string;
  description?: string;
  icon?: LucideIcon;
  summary?: string;
}

interface BuilderStepperProps {
  steps: readonly StepItem[];
  current: number;
  maxReached: number;
  allUnlocked: boolean;
  isStepValid: (index: number) => boolean;
  onSelect: (index: number) => void;
  variant: keyof typeof VARIANT;
  className?: string;
}

interface VariantProps {
  steps: readonly StepItem[];
  current: number;
  states: StepState[];
  onSelect: (index: number) => void;
  className?: string;
}

type StepState = 'current' | 'done' | 'attention' | 'locked' | 'upcoming';

const STATE_LABEL: Record<StepState, string> = {
  current: 'In progress',
  done: 'Completed',
  attention: 'Needs attention',
  locked: 'Locked, complete the previous steps first',
  upcoming: 'Not started',
};

const DOT_TONE: Record<StepState, string> = {
  current: 'bg-sky-brand text-sky-brand-ink',
  done: 'bg-success-strong text-white',
  attention: 'border-2 border-alert bg-alert text-white',
  locked: 'border border-border bg-surface-hover text-text-light',
  upcoming: 'border border-border bg-surface text-text-muted',
};

const LABEL_TONE: Record<StepState, string> = {
  current: 'font-bold text-text',
  done: 'font-semibold text-text',
  attention: 'font-semibold text-warning',
  locked: 'font-medium text-text-light',
  upcoming: 'font-medium text-text-muted',
};

const BAR_TONE: Record<StepState, string> = {
  current: 'bg-sky-brand',
  done: 'bg-success-strong',
  attention: 'bg-warning',
  locked: 'bg-border',
  upcoming: 'bg-border',
};

const ROW_TONE: Record<StepState, string> = {
  current: 'bg-sky-brand/10',
  done: 'cursor-pointer hover:bg-surface-hover',
  attention: 'cursor-pointer hover:bg-warning/8',
  locked: 'cursor-not-allowed opacity-60',
  upcoming: 'cursor-pointer hover:bg-surface-hover',
};

const STRIP_TONE: Record<StepState, string> = {
  current: 'cursor-default',
  done: 'cursor-pointer hover:bg-surface-hover',
  attention: 'cursor-pointer hover:bg-warning/8',
  locked: 'cursor-not-allowed',
  upcoming: 'cursor-pointer hover:bg-surface-hover',
};

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-sky-brand/40';

const stateOf = (index: number, current: number, maxReached: number, allUnlocked: boolean, valid: boolean): StepState => {
  if (index === current) return 'current';
  if (index < current) return valid ? 'done' : 'attention';
  if (!valid && (allUnlocked || index <= maxReached)) return 'attention';
  if (index > maxReached && !allUnlocked) return 'locked';
  return 'upcoming';
};

const stepAria = (index: number, step: StepItem, state: StepState) => `Step ${index + 1}: ${step.label}. ${STATE_LABEL[state]}`;

const doneCount = (states: StepState[]) => states.filter((s) => s === 'done').length;

const ProgressNote = ({ states }: { states: StepState[] }) => (
  <p className="sr-only" aria-live="polite">{doneCount(states)} of {states.length} steps complete</p>
);

const DOT_MARK: Partial<Record<StepState, ReactNode>> = {
  done: <Check size={13} strokeWidth={3} />,
};

const StepDot = ({ index, state }: { index: number; state: StepState }) => (
  <span
    aria-hidden="true"
    className={cn('flex size-7 shrink-0 items-center justify-center rounded-full t-meta font-display font-bold tabular-nums transition-colors duration-200 ease-out', DOT_TONE[state])}
  >
    {DOT_MARK[state] ?? index + 1}
  </span>
);

const StepRow = ({ index, step, state, onSelect, className }: { index: number; step: StepItem; state: StepState; onSelect: (index: number) => void; className: string }) => {
  const locked = state === 'locked';
  const attention = state === 'attention';
  const note = attention ? 'Needs attention' : step.summary;
  return (
    <button
      type="button"
      onClick={() => !locked && onSelect(index)}
      disabled={locked}
      aria-current={state === 'current' ? 'step' : undefined}
      aria-label={stepAria(index, step, state)}
      className={cn('flex w-full items-center gap-3 text-left transition-colors duration-200 ease-out', FOCUS, ROW_TONE[state], className)}
    >
      <StepDot index={index} state={state} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn('truncate t-card font-display', LABEL_TONE[state])}>{step.label}</span>
        {note && <span className={cn('truncate t-meta font-display', attention ? 'font-semibold text-warning' : 'text-text-muted')}>{note}</span>}
      </span>
    </button>
  );
};

const StepTimeline = ({ steps, current, states, onSelect, className }: VariantProps) => {
  const [open, setOpen] = useState(false);
  const step = steps[current];
  const pick = (index: number) => {
    onSelect(index);
    setOpen(false);
  };
  return (
    <nav aria-label="Checklist builder progress" className={cn('flex min-w-0 flex-col gap-2', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Step ${current + 1} of ${steps.length}: ${step.label}. ${open ? 'Hide' : 'Show'} all steps`}
        className={cn('flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border/60 bg-surface px-3 py-2 text-left transition-colors duration-200 ease-out hover:border-border-hover', FOCUS)}
      >
        <StepDot index={current} state="current" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="t-card font-display font-bold text-text">{step.label}</span>
          {step.description && <span className="hidden t-meta text-text-muted sm:block">{step.description}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-sky-brand/10 px-2 py-1 t-meta font-display font-semibold tabular-nums text-sky-brand-text">
          {current + 1}/{steps.length}
          <ChevronDown size={12} strokeWidth={3} aria-hidden="true" className={cn('transition-transform duration-200', open && 'rotate-180')} />
        </span>
      </button>
      <ol aria-hidden="true" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {states.map((state, index) => (
          <li key={steps[index].label} className={cn('h-1 rounded-full transition-colors duration-200', BAR_TONE[state])} />
        ))}
      </ol>
      {open && (
        <ol className="flex flex-col gap-1 rounded-xl border border-border/60 bg-surface p-1">
          {steps.map((item, index) => (
            <li key={item.label}>
              <StepRow index={index} step={item} state={states[index]} onSelect={pick} className="min-h-11 rounded-lg px-2 py-1.5" />
            </li>
          ))}
        </ol>
      )}
      <ProgressNote states={states} />
    </nav>
  );
};

const StepStrip = ({ steps, current, states, onSelect, className }: VariantProps) => (
  <nav aria-label="Checklist builder progress" className={cn('flex min-w-0 flex-col gap-1', className)}>
    <p className="t-meta font-display text-text-muted sm:hidden">
      Step {current + 1} of {steps.length} · <span className="font-bold text-text">{steps[current]?.label}</span>
    </p>
    <ol className="grid gap-1 sm:gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((step, index) => {
        const state = states[index];
        const locked = state === 'locked';
        const note = state === 'attention' ? 'Needs attention' : step.summary;
        return (
          <li key={step.label} className="min-w-0">
            <button
              type="button"
              onClick={() => !locked && onSelect(index)}
              disabled={locked}
              aria-current={state === 'current' ? 'step' : undefined}
              aria-label={stepAria(index, step, state)}
              title={note}
              className={cn('flex min-h-11 w-full flex-col gap-1.5 rounded-lg py-2 text-left transition-colors duration-200 max-sm:justify-center', FOCUS, STRIP_TONE[state])}
            >
              <span aria-hidden="true" className={cn('block h-1 w-full rounded-full transition-colors duration-200', BAR_TONE[state])} />
              <span aria-hidden="true" className="hidden min-w-0 flex-col px-1 sm:flex">
                <span className={cn('flex items-center gap-1 text-sm font-display', LABEL_TONE[state])}>
                  <span className="truncate">{step.label}</span>
                  {state === 'done' && <Check size={13} strokeWidth={3} className="shrink-0 text-success-strong dark:text-success" />}
                </span>
                <span className={cn('truncate t-meta', state === 'attention' ? 'font-semibold text-warning' : 'text-text-muted')}>{note || '\u00a0'}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
    <ProgressNote states={states} />
  </nav>
);

const VARIANT = { timeline: StepTimeline, strip: StepStrip } as const;

export const BuilderStepper = ({
  steps, current, maxReached, allUnlocked, isStepValid, onSelect, variant, className,
}: BuilderStepperProps) => {
  const states = steps.map((_, index) => stateOf(index, current, maxReached, allUnlocked, isStepValid(index)));
  const Variant = VARIANT[variant];
  return <Variant steps={steps} current={current} states={states} onSelect={onSelect} className={className} />;
};
