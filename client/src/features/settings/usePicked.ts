import { useCallback, useMemo, useState } from 'react';

/** Which items are ticked while several are being picked. */
export const usePicked = () => {
  const [active, setActive] = useState(false);
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = useCallback((id: string) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const start = useCallback(() => setActive(true), []);
  const stop = useCallback(() => {
    setActive(false);
    setIds(new Set());
  }, []);
  const replace = useCallback((next: readonly string[]) => setIds(new Set(next)), []);

  return useMemo(() => ({ active, ids, toggle, start, stop, replace }), [active, ids, toggle, start, stop, replace]);
};
