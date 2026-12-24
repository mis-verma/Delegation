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
  /** How tall the list would like to be. */
  wanted: number;
  maxHeight?: number;
}

export interface Placement {
  side: 'top' | 'bottom';
  maxHeight: number;
  /** How far the form slides up, so the list has room below the field. */
  slide: number;
  /** Empty room to add at the end of the form, when it has too little left to scroll that far. */
  spacer: number;
}

/**
 * Where a list opens: below its field, after the form has slid up as far as the list needs, so a popup's title and
 * buttons stay in view. Only a popup too small to hold a list is ignored, and only a screen with no room left below
 * makes the list open upward.
 */
export const placeList = ({ field, form, screenHeight, wanted, maxHeight = LIST_MAX_HEIGHT }: PlacementInput): Placement => {
  const target = Math.min(wanted, maxHeight);
  const enough = Math.min(target, LIST_MIN_HEIGHT);
  const screenEnd = screenHeight - FLOATING_EDGE;
  const roomTo = (end: number) => Math.floor(end - field.bottom - FLOATING_GAP);

  if (form) {
    const room = roomTo(Math.min(form.bottom - FLOATING_GAP, screenEnd));
    const slide = Math.ceil(Math.max(0, Math.min(target - room, field.top - form.top - LABEL_ROOM)));
    if (room + slide >= enough) {
      return { side: 'bottom', maxHeight: Math.min(room + slide, maxHeight), slide, spacer: Math.max(0, slide - Math.floor(form.canScroll)) };
    }
  }

  const below = roomTo(screenEnd);
  const above = Math.floor(field.top - FLOATING_GAP - FLOATING_EDGE);
  const up = below < enough && above > below;
  return { side: up ? 'top' : 'bottom', maxHeight: Math.max(0, Math.min(up ? above : below, maxHeight)), slide: 0, spacer: 0 };
};

/** The nearest scrolling part of the popup a field sits in, or nothing when it sits on the page itself. */
export const scrollingFormOf = (field: HTMLElement): HTMLElement | null => {
  const popup = field.closest('[role="dialog"]');
  for (let el = field.parentElement; popup && el; el = el === popup ? null : el.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
};

const SLIDE_MS = 180;

/** Slides a form to a scroll position. The smooth scrolling built into browsers has no set length, so a list could not keep up with it. */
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

/** Ends a form's slide back at once, so a list opened right after another starts from a form at rest. */
export const settleNow = (form: HTMLElement) => settling.get(form)?.();

/** Slides a form up to make room for a list. What it returns lets the form settle back once the list has closed. */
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
