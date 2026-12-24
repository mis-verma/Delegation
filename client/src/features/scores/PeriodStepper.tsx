import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DateRangePicker, type DateRangeValue } from '../../components';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { windowFor } from '../dashboard/scorePeriods';
import { TOOLBAR_ICON_BUTTON } from './controlStyles';
import { periodOf, scopeOf, stepWindow, type WindowScope } from './scoresDisplay';

const SCOPES: readonly WindowScope[] = ['week', 'month', 'quarter', 'year', 'custom'];
const SCOPE_LABEL: Record<WindowScope, string> = { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year', custom: 'Custom' };
const SCOPE_SHORT: Partial<Record<WindowScope, string>> = { quarter: 'Qtr', custom: 'Range' };

interface PeriodStepperProps {
  from: string;
  to: string;
  today: string;
  /** The window in words, for custom dates that are not a week, month, quarter or year. */
  label: string;
  range: DateRangeValue;
  onWindow: (from: string, to: string) => void;
  onRange: (range: DateRangeValue) => void;
}

/** The period every report page opens with: a switch, then arrows around its name, or the dates when they are the viewer's own. */
export const PeriodStepper = ({ from, to, today, label, range, onWindow, onRange }: PeriodStepperProps) => {
  const [pickingCustom, setPickingCustom] = useState(false);
  const [draft, setDraft] = useState<{ base: DateRangeValue; value: DateRangeValue } | null>(null);
  const shownRange = draft && draft.base === range ? draft.value : range;

  const scope = scopeOf(from, to, today);
  const known = periodOf(from, to, today);
  // This year goes without saying: "13 Dec to 19 Dec", not "13 Dec 2026 to 19 Dec 2026".
  const windowLabel = (known ? windowFor(known.period, known.offset, today).label : label).replaceAll(` ${today.slice(0, 4)}`, '');
  const custom = pickingCustom || scope === 'custom';
  const stepLabel = scope === 'custom' ? 'dates' : scope;

  const step = (direction: -1 | 1) => {
    const next = stepWindow(from, to, direction, today);
    onWindow(next.from, next.to);
  };
  const chooseScope = (next: WindowScope) => {
    if (next === 'custom') {
      setPickingCustom(true);
      return;
    }
    setPickingCustom(false);
    const w = windowFor(next, 0, today);
    onWindow(w.from, w.to);
  };
  const changeRange = (next: DateRangeValue) => {
    if (next.from && next.to) {
      setDraft(null);
      onRange(next);
    } else {
      setDraft({ base: range, value: next });
    }
  };

  return (
    <>
      <PeriodTabControl value={pickingCustom ? 'custom' : scope} options={SCOPES} labels={SCOPE_LABEL} shortLabels={SCOPE_SHORT} onChange={chooseScope} fill="phone" className="w-full sm:w-auto max-sm:[&_button]:px-1.5" />
      {/* Own dates show once, in the picker; a set period steps with arrows around its name. */}
      {custom ? (
        <DateRangePicker value={shownRange} onChange={changeRange} placeholder="Pick dates" placeholderIsValue className="min-w-0 flex-1 sm:w-64 sm:flex-none" triggerClassName="min-h-11 w-full" />
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
          <button type="button" onClick={() => step(-1)} className={TOOLBAR_ICON_BUTTON} aria-label={`Previous ${stepLabel}`}><ChevronLeft className="size-4" aria-hidden="true" /></button>
          <span className="min-w-0 flex-1 text-center t-meta font-display font-semibold leading-snug text-text line-clamp-2 sm:flex-none">{windowLabel}</span>
          <button type="button" onClick={() => step(1)} disabled={to >= today} className={cn(TOOLBAR_ICON_BUTTON, 'disabled:invisible')} aria-label={`Next ${stepLabel}`}><ChevronRight className="size-4" aria-hidden="true" /></button>
        </div>
      )}
    </>
  );
};
