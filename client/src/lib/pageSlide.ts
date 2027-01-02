import type { createBrowserRouter, RouterNavigateOptions, To } from 'react-router';
import { slideBetween, type PageSlide } from './appNav';
import { onPopupStep } from './useCloseOnBack';

type Router = ReturnType<typeof createBrowserRouter>;

const PHONE = '(max-width: 767px)';
const PHONE_MOTION = '(max-width: 767px) and (prefers-reduced-motion: no-preference)';
/** A drawer, sheet or modal still on screen. A closed drawer stays in the page, inert. */
const OPEN_LAYER = '[role="dialog"]:not([inert], [data-state="closed"])';

/** Set only when the page itself has to play the slide: the browser's own page transition was not used. */
let ownSlide: PageSlide | null = null;

/** A page opened from a popup takes the popup's step in history, so one Back returns to the page under it, not two. */
export const leaveFromPopups = (router: Router) => {
  const navigate = router.navigate as (to: To | number | null, opts?: RouterNavigateOptions) => Promise<void>;
  const go = (to: To | number | null, opts?: RouterNavigateOptions) =>
    navigate(to, typeof to !== 'number' && onPopupStep() ? { ...opts, replace: true } : opts);
  router.navigate = go as Router['navigate'];
};

/**
 * Keeps the browser's own page transition for phones, where two pages slide past each other. It makes React build the new
 * page in one go, which freezes the screen on a heavy page. Without it the page is built in small slices.
 */
export const limitPageTransitions = (router: Router) => {
  const navigate = router.navigate as (to: To | null, opts?: RouterNavigateOptions) => Promise<void>;
  const go = (to: To | null, opts?: RouterNavigateOptions) =>
    navigate(to, opts?.viewTransition && !window.matchMedia(PHONE).matches ? { ...opts, viewTransition: false } : opts);
  router.navigate = go as Router['navigate'];
};

/**
 * Tells the page which way to slide on a phone. `index.css` reads it from `data-page-slide` on the root element.
 * Nothing slides when only a filter changed, when a menu or popup is closing over the page (that is the motion then),
 * or when the browser already moved the page with its own back gesture.
 */
export const trackPageSlides = (router: Router) => {
  const root = document.documentElement;
  let { pathname } = router.state.location;
  let gestureMoved = false;
  window.addEventListener('popstate', (e) => { gestureMoved = e.hasUAVisualTransition; }, true);

  router.subscribe((state, { viewTransitionOpts }) => {
    const from = pathname;
    pathname = state.location.pathname;
    if (from === pathname) {
      if (viewTransitionOpts) delete root.dataset.pageSlide;
      return;
    }
    const popped = state.historyAction === 'POP';
    const still = (popped && gestureMoved) || document.querySelector(OPEN_LAYER) !== null;
    const slide = still ? null : slideBetween(from, pathname, popped);
    const byBrowser = !!viewTransitionOpts && 'startViewTransition' in document;
    if (slide) root.dataset.pageSlide = slide;
    else delete root.dataset.pageSlide;
    ownSlide = byBrowser ? null : slide;
  });
};

/** The short slide a page plays as it appears, where the browser did not move the two pages itself. */
export const playOwnSlide = (page: HTMLElement | null) => {
  if (!page || !ownSlide || !window.matchMedia(PHONE_MOTION).matches) return;
  const from = ownSlide === 'forward' ? '2.5rem' : '-2.5rem';
  const motion = page.animate(
    [{ opacity: 0, transform: `translateX(${from})` }, { opacity: 1, transform: 'none' }],
    { duration: 220, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
  );
  return () => motion.cancel();
};
