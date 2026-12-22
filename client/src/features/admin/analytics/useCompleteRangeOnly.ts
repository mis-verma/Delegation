import { useState } from 'react';
import type { DateRangeValue } from '../../../components';

/** Holds a half-picked range back until both ends are set, so the page never loads for one day of a longer choice. */
export const useCompleteRangeOnly = (range: DateRangeValue, onRangeChange: (range: DateRangeValue) => void) => {
  const [draft, setDraft] = useState<{ base: DateRangeValue; value: DateRangeValue } | null>(null);
  const shown = draft && draft.base === range ? draft.value : range;

  const handleChange = (next: DateRangeValue) => {
    if (next.from && next.to) {
      setDraft(null);
      onRangeChange(next);
    } else if (!next.from && !next.to) {
      setDraft(null);
      onRangeChange({ from: null, to: null });
    } else {
      setDraft({ base: range, value: next });
    }
  };

  return { shown, handleChange };
};
