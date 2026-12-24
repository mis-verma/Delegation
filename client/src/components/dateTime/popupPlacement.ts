import { FLOATING_EDGE, FLOATING_GAP } from '../ui/floating';

/** About six rows under a search box. Longer lists scroll. */
export const LIST_MAX_HEIGHT = 328;
/** Less than this (a search box and three rows) is too short to choose from. */
export const LIST_MIN_HEIGHT = 176;
/** Kept in view above a field that slides up to make room, so its label still shows. */
const LABEL_ROOM = 40;

interface Span { top: number; bottom: number }

export interface PlacementInput {
  field: Span;
  /** The part of the form that scrolls, between a popup's title and its buttons. Left out on a plain page. */
  form?: Span & { canScroll: number };
  screenHeight: number;
  /** How tall the popup would like to be. */
  wanted: number;
  /** The least it can be and still be used. A list can lose rows; a calendar cannot. */
  least?: number;
  maxHeight?: number;
}

export interface Placement {
  side: 'top' | 'bottom';
  maxHeight: number;
  /** How far the form slides up, so the popup has room below the field. */
  slide: number;
  /** Empty room to add at the end of the form, when it has too little left to scroll that far. */
  spacer: number;
}

/**
 * Where a popup opens: below its field, after the form has slid up as far as it needs, so the title and buttons of the
 * dialog it sits in stay in view. A dialog too small for that lets the popup hang over its buttons, and only a screen
 * with no room left below makes it open upward.
 */
export const placePopup = ({ field, form, screenHeight, wanted, least = LIST_MIN_HEIGHT, maxHeight = LIST_MAX_HEIGHT }: PlacementInput): Placement => {
  const target = Math.min(wanted, maxHeight);
  const enough = Math.min(target, least);
  const screenEnd = screenHeight - FLOATING_EDGE;
  const canSlide = form ? Math.max(0, field.top - form.top - LABEL_ROOM) : 0;

  const below = (end: number, slideUpTo: number): Placement => {
    const room = Math.floor(end - field.bottom - FLOATING_GAP);
    const slide = Math.ceil(Math.max(0, Math.min(target - room, slideUpTo)));
    return { side: 'bottom', maxHeight: Math.max(0, Math.min(room + slide, maxHeight)), slide, spacer: Math.max(0, slide - Math.floor(form?.canScroll ?? 0)) };
  };

  const tries = [
    ...(form ? [below(Math.min(form.bottom - FLOATING_GAP, screenEnd), canSlide)] : []),
    below(screenEnd, 0),
    ...(canSlide > 0 ? [below(screenEnd, canSlide)] : []),
    { side: 'top' as const, maxHeight: Math.max(0, Math.min(Math.floor(field.top - FLOATING_GAP - FLOATING_EDGE), maxHeight)), slide: 0, spacer: 0 },
  ];
  return tries.find((t) => t.maxHeight >= enough) ?? tries.reduce((best, t) => (t.maxHeight > best.maxHeight ? t : best));
};

/** How far to nudge a popup sideways from its field's left edge so all of it is on the screen. */
export const nudgeInto = (left: number, width: number, screenWidth: number) =>
  Math.max(FLOATING_EDGE, Math.min(left, screenWidth - FLOATING_EDGE - width)) - left;

/** The nearest scrolling part of the popup a field sits in, or nothing when it sits on the page itself. */
export const scrollingFormOf = (field: HTMLElement): HTMLElement | null => {
  const popup = field.closest('[role="dialog"]');
  for (let el = field.parentElement; popup && el; el = el === popup ? null : el.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
};

const SLIDE_MS = 180;

/** Slides a form to a scroll position. The smooth scrolling built into browsers has no set length, so a popup could not keep up with it. */
const slideTo = (form: HTMLElement, to: number, onDone?: () => void): (() => void) => {
  const from = form.scrollTop;
  let frame = 0;
  const finish = () => {
    form.scrollTop = to;
    onDone?.();
  };
  if (Math.abs(to - from) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish();
    return () => {};
  }
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / SLIDE_MS);
    if (t === 1) return finish();
    form.scrollTop = from + (to - from) * (1 - (1 - t) ** 3);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
};

const settling = new WeakMap<HTMLElement, () => void>();

/** Ends a form's slide back at once, so a popup opened right after another starts from a form at rest. */
export const settleNow = (form: HTMLElement) => settling.get(form)?.();

/** Slides a form up to make room for a popup. What it returns lets the form settle back once the popup has closed. */
export const makeRoom = (form: HTMLElement, { slide, spacer }: Pick<Placement, 'slide' | 'spacer'>): (() => void) => {
  if (slide <= 0) return () => {};
  const { maxHeight, paddingBottom } = form.style;
  const natural = form.scrollHeight - form.clientHeight;
  if (spacer > 0) {
    // Held at its height first, or a popup sized by its content would grow with the spacer.
    form.style.maxHeight = `${form.offsetHeight}px`;
    form.style.paddingBottom = `${parseFloat(getComputedStyle(form).paddingBottom) + spacer}px`;
  }
  const stop = slideTo(form, form.scrollTop + slide);
  return () => {
    stop();
    if (spacer <= 0) return;
    const rest = () => {
      settling.delete(form);
      form.style.maxHeight = maxHeight;
      form.style.paddingBottom = paddingBottom;
    };
    const cancel = slideTo(form, Math.min(form.scrollTop, natural), rest);
    if (form.style.maxHeight !== maxHeight || form.style.paddingBottom !== paddingBottom) settling.set(form, () => { cancel(); rest(); });
  };
};
