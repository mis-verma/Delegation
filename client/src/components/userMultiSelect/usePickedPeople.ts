import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useInstantChoice } from '../slidingTabs/useInstantChoice';

/** Ticks that show at once; the page around the list catches up right after, so quick taps never wait for it. */
export const usePickedPeople = (selected: string[], onChange: (ids: string[]) => void) => {
  const [shown, choose] = useInstantChoice(selected, onChange);
  const picked = useMemo<ReadonlySet<string>>(() => new Set(shown), [shown]);

  // The handlers never change, so a tap redraws only the row that changed.
  const latest = useRef({ shown, choose });
  useEffect(() => {
    latest.current = { shown, choose };
  });
  const setPeople = useCallback((ids: readonly string[], on: boolean) => {
    const { shown: before, choose: change } = latest.current;
    const next = new Set(before);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    // Two taps can land before the next draw; the second one must build on the first.
    latest.current = { shown: [...next], choose: change };
    change([...next]);
  }, []);
  const toggle = useCallback((id: string) => setPeople([id], !latest.current.shown.includes(id)), [setPeople]);

  return { picked, toggle, setPeople };
};
