import { useMemo } from 'react';
import { buildQuickDueOptions } from './buildQuickDueOptions';

const sameMoment = (a: Date | null, b: Date) => !!a && a.getTime() === b.getTime();

export const QuickDueOptions = ({ value, onPick }: { value: Date | null; onPick: (date: Date) => void }) => {
  const options = useMemo(() => buildQuickDueOptions(), []);

  return (
    // One even row on a phone, so the last chip never drops onto a line of its own.
    <div className="grid grid-flow-col auto-cols-fr max-[359px]:auto-cols-auto gap-1.5 max-[359px]:gap-1 sm:flex sm:flex-wrap sm:gap-2" role="group" aria-label="Quick due dates">
      {options.map(({ label, date }) => {
        const selected = sameMoment(value, date);
        return (
          <button
            key={label}
            type="button"
            onClick={() => onPick(date)}
            aria-pressed={selected}
            className={`h-8 pointer-coarse:h-11 min-w-0 whitespace-nowrap px-2 max-[359px]:px-1.5 sm:px-3 rounded-full border t-meta font-display font-semibold transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent] ${
              selected
                ? 'border-primary-500/60 bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300'
                : 'border-border/60 bg-surface text-text-secondary hover:border-border-hover hover:text-text'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};
