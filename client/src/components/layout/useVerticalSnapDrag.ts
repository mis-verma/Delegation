import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { haptic } from '../../lib/haptics';

/** Finger travel before a press counts as a drag rather than a tap. */
const TAP_SLOP_PX = 6;
/** How far ahead a flick carries the element, so a quick swipe lands on the next stop like it has weight. */
const FLICK_MS = 160;
/** Past the end stops the element follows the finger at this fraction: a soft rubber band, not a wall. */
const RUBBER = 0.3;
const STOPS = 3;

/** The stop closest to where the element would come to rest. */
export const nearestStop = (projected: number, stops: readonly number[]): number =>
  stops.reduce((best, stop, i) => (Math.abs(stop - projected) < Math.abs((stops[best] ?? 0) - projected) ? i : best), 0);

/** Even stops from 0 (resting place) up to `max`, in px of lift. */
export const stopsFor = (max: number): number[] =>
  Array.from({ length: STOPS }, (_, i) => Math.round((Math.max(0, max) * i) / (STOPS - 1)));

const rubberBand = (lift: number, max: number) =>
  lift < 0 ? lift * RUBBER : lift > max ? max + (lift - max) * RUBBER : lift;

const readStop = (key: string) => {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isInteger(n) && n >= 0 && n < STOPS ? n : 0;
  } catch {
    return 0;
  }
};

const saveStop = (key: string, stop: number) => {
  try {
    localStorage.setItem(key, String(stop));
  } catch {
    void 0;
  }
};

interface Options {
  storageKey: string;
  /** Room kept free above the highest stop (the top bar), in px. */
  topReserve: number;
  /** Distance from the viewport bottom to the element's resting place, in px. */
  bottomOffset: number;
  /** The element's own height, in px. */
  height: number;
}

/**
 * Drag a fixed element up or down; on release it settles on the nearest of three stops (bottom, middle, top) with a
 * small springy overshoot, carried by the flick's speed. Taps still reach the buttons inside. The stop is remembered.
 */
export const useVerticalSnapDrag = <T extends HTMLElement>({ storageKey, topReserve, bottomOffset, height }: Options) => {
  const ref = useRef<T>(null);
  const [stop, setStop] = useState(() => readStop(storageKey));
  const [viewport, setViewport] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight));
  const drag = useRef<{ startY: number; startLift: number; lift: number; lastY: number; lastT: number; velocity: number; moving: boolean } | null>(null);
  const swallowClick = useRef(false);
  const detach = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onResize = () => setViewport(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      detach.current?.();
    };
  }, []);

  const max = viewport - bottomOffset - topReserve - height;
  const stops = stopsFor(max);
  const lift = stops[stop] ?? 0;

  const place = (el: T, px: number, animate: boolean) => {
    el.style.transition = animate ? '' : 'none';
    el.style.translate = `0 ${-px}px`;
  };

  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    const dy = d.startY - e.clientY;
    if (!d.moving) {
      if (Math.abs(dy) < TAP_SLOP_PX) return;
      d.moving = true;
    }
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.velocity = (d.lastY - e.clientY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    d.lift = rubberBand(d.startLift + dy, max);
    place(el, d.lift, false);
  };

  const finish = () => {
    detach.current?.();
    const d = drag.current;
    const el = ref.current;
    drag.current = null;
    if (!d?.moving || !el) return;
    swallowClick.current = true;
    const next = nearestStop(d.lift + d.velocity * FLICK_MS, stops);
    place(el, stops[next] ?? 0, true);
    if (next !== stop) {
      haptic('tap');
      setStop(next);
      saveStop(storageKey, next);
    }
  };

  // Moves are followed on the window, not the element: a mouse leaves the element before it starts to follow, and
  // capturing the pointer up front would steal the click from the button under a plain tap.
  const onPointerDown = (e: ReactPointerEvent<T>) => {
    if (e.button !== 0) return;
    swallowClick.current = false;
    drag.current = { startY: e.clientY, startLift: lift, lift, lastY: e.clientY, lastT: e.timeStamp, velocity: 0, moving: false };
    detach.current?.();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    detach.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      detach.current = null;
    };
  };

  const onClickCapture = (e: ReactMouseEvent<T>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  return {
    ref,
    style: { translate: `0 ${-lift}px` },
    handlers: { onPointerDown, onClickCapture },
  };
};
