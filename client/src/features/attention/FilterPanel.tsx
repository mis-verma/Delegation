import { useCallback, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { Button, CountBadge } from '../../components';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { PICKER_SHEET_QUERY } from '../../components/dateTime/calendarCore';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { FilterPanelCloseContext } from './filterPanelContext';

export interface FilterPanelStep {
  onPrev: () => void;
  onNext: () => void;
  nextDisabled: boolean;
  prevLabel: string;
  nextLabel: string;
}

interface FilterPanelProps {
  /** What the button says: usually the period, so the current range is visible without opening it. */
  label: string;
  /** How many filters are narrowing the list. Shown as a badge, and Reset appears when it is above zero. */
  count: number;
  onReset?: () => void;
  /** Previous and next arrows beside the button, from 640px up, so stepping through periods needs no panel. */
  step?: FilterPanelStep;
  children: ReactNode;
}

// One button that opens every control for a list: view, period, place and layout. It closes with
// Done, so a phone user is never left hunting for how to get back to the list.
const STEP_BUTTON = 'hidden size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border/60 bg-surface text-text-muted outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border/60 sm:inline-flex';

export const FilterPanel = ({ label, count, onReset, step, children }: FilterPanelProps) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const asSheet = useMediaQuery(PICKER_SHEET_QUERY);
  const resettable = !!onReset && count > 0;
  return (
    <FilterPanelCloseContext.Provider value={close}>
    {step && (
      <button type="button" onClick={step.onPrev} aria-label={step.prevLabel} title={step.prevLabel} className={STEP_BUTTON}>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
    )}
    <PickerShell
      bare
      open={open}
      onOpenChange={setOpen}
      title="Filters"
      popoverClassName="flex w-[min(20rem,calc(100vw-2rem))] flex-col overflow-hidden p-0"
      trigger={(
        <button
          type="button"
          aria-label={`${label === 'Filters' ? label : 'Period and filters'}${count ? `, ${count} applied` : ''}`}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-border/60 bg-surface px-3.5 t-meta font-display font-semibold text-text outline-none transition-colors duration-150 hover:border-border-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 data-[state=open]:border-primary-500/50"
        >
          <SlidersHorizontal className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          <span className="whitespace-nowrap max-sm:sr-only">{label}</span>
          <CountBadge count={count} label={`${count} filters applied`} />
        </button>
      )}
      sheetFooter={(
        <div className="flex gap-2">
          {resettable && <Button type="button" variant="outline" className="h-11 flex-1 font-display" onClick={onReset}>Reset</Button>}
          <Button type="button" className="h-11 flex-1 font-display" onClick={close}>Done</Button>
        </div>
      )}
    >
      {asSheet ? <div className="flex flex-col gap-4 pt-1">{children}</div> : (
        <>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5">
            <h2 className="t-card font-display font-bold text-text">Filters</h2>
            {resettable && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:text-primary-900 focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-8 pointer-coarse:min-h-11 dark:text-primary-300 dark:hover:text-primary-200"
              >
                Reset
              </button>
            )}
          </div>
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-3 custom-scrollbar">{children}</div>
          <div className="shrink-0 border-t border-border/60 p-2.5">
            <Button type="button" className="h-11 w-full" onClick={close}>Done</Button>
          </div>
        </>
      )}
    </PickerShell>
    {step && (
      <button type="button" onClick={step.onNext} disabled={step.nextDisabled} aria-label={step.nextLabel} title={step.nextLabel} className={STEP_BUTTON}>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    )}
    </FilterPanelCloseContext.Provider>
  );
};

// A labelled group inside the panel. The title says what the controls below it change.
export const FilterSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h3 className="t-meta font-display font-semibold text-text-secondary">{title}</h3>
    {children}
  </section>
);
