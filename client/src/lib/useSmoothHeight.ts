import { useEffect, useLayoutEffect, useRef } from 'react';

const GLIDE: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/** For a box whose content is swapped for another: it glides to the new height when `view` changes, instead of making what is under it jump. */
export const useSmoothHeight = <T extends HTMLElement>(view: string) => {
  const box = useRef<T>(null);
  const height = useRef<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => { height.current = el.offsetHeight; });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    const from = height.current;
    if (!el || from === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = el.offsetHeight;
    if (from !== to) el.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${to}px`, overflow: 'clip' }], GLIDE);
  }, [view]);

  return box;
};
