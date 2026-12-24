import { useState, type ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { HOW_LINE_LABEL, HOW_LINE_ORDER, MODULE_LABEL, SCORE_LABEL, howCalculated, type ScoreFigure, type ScoreModule } from '../../lib/scoreLabels';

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

/** The small "?" beside a figure: a box beside it, or a bottom sheet on phones. */
export const HintPopover = ({ label, children }: HintPopoverProps) => {
  const [open, setOpen] = useState(false);
  return (
    <PickerShell bare open={open} onOpenChange={setOpen} title={label} popoverClassName="w-[19rem] max-h-[70svh]" trigger={(
      <button
        type="button"
        aria-label={label}
        className="relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-text-light transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
      >
        <CircleHelp className="size-4" aria-hidden="true" />
      </button>
    )}>
      <div className="flex flex-col gap-2 pt-1 t-meta leading-relaxed text-text-secondary">{children}</div>
    </PickerShell>
  );
};

const FigureBlock = ({ figure, module, first }: { figure: ScoreFigure; module?: ScoreModule; first: boolean }) => {
  const lines = howCalculated(figure, module);
  return (
    <div className={cn('flex flex-col gap-2', !first && 'mt-2 border-t border-border/60 pt-2')}>
      <p className="t-card font-display font-bold text-text">{SCORE_LABEL[figure]}</p>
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
  <HintPopover label={label ?? `How is ${SCORE_LABEL[figure]} calculated`}>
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
