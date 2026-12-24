import { useCallback, useEffect, useRef, useState } from 'react';
import { LIST_MAX_HEIGHT, LIST_MIN_HEIGHT, makeRoom, nudgeInto, placePopup, scrollingFormOf, settleNow, type Placement } from './popupPlacement';

export type PopupAlign = 'start' | 'center' | 'end';

interface PopupPlace extends Placement { align: 'start' | 'end'; alignOffset: number }

interface Options {
  enabled: boolean;
  open: boolean;
  align: PopupAlign;
  /** A list may be cut short and scroll; anything else is kept whole when it can be. */
  list: boolean;
  maxHeight?: number;
}

const PANEL_MAX_HEIGHT = 576;
/** Room for a whole calendar. A longer panel scrolls between its heading and its button rather than turn upward. */
const PANEL_MIN_HEIGHT = 380;

/** Settles where a popup goes before it is first drawn, so it never flips or resizes in front of the reader. */
export const usePopupPlace = ({ enabled, open, align, list, maxHeight = list ? LIST_MAX_HEIGHT : PANEL_MAX_HEIGHT }: Options) => {
  const fieldRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<PopupPlace | null>(null);
  const giveBack = useRef<(() => void) | null>(null);

  const settle = useCallback(() => {
    const field = fieldRef.current;
    const popup = popupRef.current;
    if (!enabled || !popup || !field) return;
    // Once a form has slid for this popup it stays put until the popup closes.
    const form = giveBack.current ? null : scrollingFormOf(field);
    if (form) settleNow(form);
    const box = field.getBoundingClientRect();
    const formBox = form?.getBoundingClientRect();

    // Measured at its final width and free of the last height it was given.
    popup.parentElement?.style.setProperty('--radix-popper-anchor-width', `${box.width}px`);
    const given = popup.style.maxHeight;
    popup.style.maxHeight = `${maxHeight}px`;
    const natural = popup.querySelector('[aria-busy="true"]') && list ? maxHeight : popup.offsetHeight;
    const width = popup.offsetWidth;
    popup.style.maxHeight = given;

    const next = placePopup({
      field: box,
      form: form && formBox ? { top: formBox.top, bottom: formBox.bottom, canScroll: form.scrollHeight - form.clientHeight - form.scrollTop } : undefined,
      screenHeight: window.innerHeight,
      wanted: natural,
      least: list ? LIST_MIN_HEIGHT : PANEL_MIN_HEIGHT,
      maxHeight,
    });
    const left = align === 'end' ? box.right - width : align === 'center' ? box.left + (box.width - width) / 2 : box.left;
    const nudge = nudgeInto(left, width, window.innerWidth);
    setPlace(align === 'end' ? { ...next, align, alignOffset: -nudge } : { ...next, align: 'start', alignOffset: left + nudge - box.left });
    if (form && next.slide > 0) giveBack.current = makeRoom(form, next);
  }, [enabled, align, list, maxHeight]);

  const attach = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node;
    settle();
  }, [settle]);

  useEffect(() => {
    if (!enabled || !open) return;
    window.addEventListener('resize', settle);
    // A field that shows its picks as chips can grow a line while the popup is open.
    let height = fieldRef.current?.offsetHeight;
    const watch = new ResizeObserver(() => {
      if (fieldRef.current?.offsetHeight === height) return;
      height = fieldRef.current?.offsetHeight;
      settle();
    });
    if (fieldRef.current) watch.observe(fieldRef.current);
    return () => {
      window.removeEventListener('resize', settle);
      watch.disconnect();
    };
  }, [enabled, open, settle]);

  // The form settles back as the popup leaves, not after it has gone.
  useEffect(() => {
    if (!open) return;
    return () => {
      giveBack.current?.();
      giveBack.current = null;
    };
  }, [open]);

  return { fieldRef, popupRef, attach, place, maxHeight };
};
