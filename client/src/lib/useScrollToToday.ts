import { useEffect, type RefObject } from 'react';

const PEEK_PX = 24;

/**
 * Opens a wide day grid with today in view, clear of any total columns pinned over its right edge. Mark today's header
 * with `data-today="true"` and each pinned header with `data-pinned`.
 */
export const useScrollToToday = (ref: RefObject<HTMLElement | null>, resetKey: string) => {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const today = el.querySelector<HTMLElement>('[data-today="true"]');
    if (!today) {
      el.scrollLeft = 0;
      return;
    }
    // A pinned column only covers the days where it is actually stuck: phones let it scroll away with the rest.
    const covered = [...el.querySelectorAll<HTMLElement>('[data-pinned]')]
      .reduce((sum, th) => (getComputedStyle(th).right === 'auto' ? sum : sum + th.offsetWidth), 0);
    el.scrollLeft = Math.max(0, today.offsetLeft + today.offsetWidth + (covered ? 0 : PEEK_PX) - (el.clientWidth - covered));
  }, [ref, resetKey]);
};
