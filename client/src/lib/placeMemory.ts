import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useLocation, useNavigationType, type createBrowserRouter } from 'react-router';

type Router = ReturnType<typeof createBrowserRouter>;

interface Place {
  /** Unset until the page is left. */
  top?: number;
  kept: Map<string, unknown>;
}

const MAX_PLACES = 100;
const HOLD_MS = 10_000;
const USER_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** How each step in the browser's history was left, by its location key. */
const places = new Map<string, Place>();
let scroller: HTMLElement | null = null;
/** Where a page that is still filling in is being brought back to. */
let heldTop: number | null = null;

/** What was kept for one step in history. */
export const placeAt = (key: string): Place => {
  const known = places.get(key);
  if (known) return known;
  const place: Place = { kept: new Map() };
  places.set(key, place);
  if (places.size > MAX_PLACES) places.delete(places.keys().next().value!);
  return place;
};

/** Notes where a page was left, just before the next one is drawn. */
export const trackPlaces = (router: Router) => {
  let { key, pathname } = router.state.location;
  router.subscribe(({ location, historyAction }) => {
    if (location.key === key) return;
    const left = placeAt(key);
    if (scroller) left.top = heldTop ?? scroller.scrollTop;
    // A filter changed: still the same place, under a new key.
    if (historyAction === 'REPLACE' && location.pathname === pathname) {
      const place = placeAt(location.key);
      place.top = left.top;
      place.kept = new Map(left.kept);
    }
    ({ key, pathname } = location);
  });
};

/** Scrolls to `top` and stays there while the page fills in, until the person moves it themselves. */
const holdAt = (el: HTMLElement, top: number) => {
  heldTop = top;
  const place = () => { el.scrollTop = top; };
  const observer = new ResizeObserver(place);
  const stop = () => {
    heldTop = null;
    observer.disconnect();
    window.clearTimeout(timer);
    USER_MOVES.forEach((type) => window.removeEventListener(type, stop, true));
  };
  const timer = window.setTimeout(stop, HOLD_MS);
  USER_MOVES.forEach((type) => window.addEventListener(type, stop, { capture: true, passive: true }));
  place();
  for (const part of [el, ...el.children]) observer.observe(part);
  return stop;
};

/** For something that fills the page without a new path. Coming back to it, its own place wins. */
export const openAtTop = () => { if (scroller && heldTop === null) scroller.scrollTop = 0; };

const atTop = () => 0;

/** For the element that scrolls: a new page opens at its top, or at `startOf` it, and going back finds the page where it was left. */
export const usePlaceScroll = (ref: RefObject<HTMLElement | null>, startOf: (pathname: string) => number = atTop) => {
  const { key, pathname, hash } = useLocation();
  const action = useNavigationType();
  const shownPath = useRef<string | null>(null);
  const stop = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    scroller = ref.current;
    return () => {
      stop.current?.();
      scroller = null;
    };
  }, [ref]);

  useLayoutEffect(() => {
    const el = ref.current;
    const samePage = shownPath.current === pathname;
    shownPath.current = pathname;
    if (!el || (samePage && action === 'REPLACE')) return;
    stop.current?.();
    stop.current = null;
    // A hash names the row to open at, and the page scrolls to it itself.
    const start = samePage || hash ? undefined : startOf(pathname);
    const top = (action === 'POP' ? places.get(key)?.top : undefined) ?? start;
    if (top) stop.current = holdAt(el, top);
    else if (top === 0) el.scrollTop = 0;
  }, [ref, startOf, key, pathname, hash, action]);
};
