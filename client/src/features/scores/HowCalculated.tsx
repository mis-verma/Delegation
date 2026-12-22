import type { ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { HOW_LINE_LABEL, HOW_LINE_ORDER, MODULE_LABEL, figureLabel, howCalculated, type ScoreFigure, type ScoreModule } from '../../lib/scoreLabels';

interface HowCalculatedProps {
  figure: ScoreFigure;
  module?: ScoreModule;
  label?: string;
  /** Rules for the figures on this page, listed under the explanation. */
  notes?: readonly string[];
}

interface HintPopoverProps {
  label: string;
  children: ReactNode;
}

export const HintPopover = ({ label, children }: HintPopoverProps) => (
  <Popover>
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={label}
        className="relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-text-light transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
      >
        <CircleHelp className="size-4" aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" collisionPadding={16} className="flex max-h-[min(70svh,var(--radix-popover-content-available-height))] w-[min(19rem,calc(100vw-2rem))] flex-col gap-2 overflow-y-auto p-3 t-meta leading-relaxed text-text-secondary">
      {children}
    </PopoverContent>
  </Popover>
);

const FigureBlock = ({ figure, module, first }: { figure: ScoreFigure; module?: ScoreModule; first: boolean }) => {
  const name = figureLabel(figure, module);
  const lines = howCalculated(figure, module);
  return (
    <div className={cn('flex flex-col gap-2', !first && 'mt-2 border-t border-border/60 pt-2')}>
      <p className="t-card font-display font-bold text-text">{name}</p>
      {HOW_LINE_ORDER.map((k) => (
        <p key={k}>
          <span className="font-semibold text-text">{HOW_LINE_LABEL[k]}: </span>
          {lines[k]}
        </p>
      ))}
    </div>
  );
};

export const HowCalculated = ({ figure, module, label, notes = [] }: HowCalculatedProps) => (
  <HintPopover label={label ?? `How is ${figureLabel(figure, module)} calculated`}>
    <FigureBlock figure={figure} module={module} first />
    {notes.length > 0 && (
      <ul className="mt-2 flex list-disc flex-col gap-1.5 border-t border-border/60 pt-2 pl-4">
        {notes.map((note) => <li key={note}>{note}</li>)}
      </ul>
    )}
  </HintPopover>
);

// One module's whole figure set (completion, compliance, on time) explained in a single popover, instead of one "?" per figure.
const MODULE_FIGURES: readonly ScoreFigure[] = ['completion', 'compliance', 'onTime'];

export const ModuleHowCalculated = ({ module }: { module: ScoreModule }) => (
  <HintPopover label={`How the ${MODULE_LABEL[module]} figures are calculated`}>
    {MODULE_FIGURES.map((figure, i) => <FigureBlock key={figure} figure={figure} module={module} first={i === 0} />)}
  </HintPopover>
);
