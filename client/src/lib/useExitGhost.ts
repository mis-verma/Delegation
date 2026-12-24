import { useLayoutEffect, useRef, type RefObject } from 'react';

const FIELDS = 'input:not([type="file"]), textarea, select';

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** What a cloned node loses: typed text, ticks and how far each part was scrolled. */
const copyLiveState = (from: HTMLElement, to: HTMLElement) => {
  const typed = to.querySelectorAll<Field>(FIELDS);
  from.querySelectorAll<Field>(FIELDS).forEach((field, i) => {
    typed[i].value = field.value;
    if (field instanceof HTMLInputElement) (typed[i] as HTMLInputElement).checked = field.checked;
  });
  const copies = to.querySelectorAll('*');
  from.querySelectorAll('*').forEach((el, i) => {
    if (el.scrollTop) copies[i].scrollTop = el.scrollTop;
  });
};

/** Leaves a lifeless copy of a popup on the page just long enough to play its closing animation. */
const playExit = (popup: HTMLElement): HTMLElement | null => {
  const ghost = popup.cloneNode(true) as HTMLElement;
  ghost.dataset.state = 'closed';
  ghost.dataset.exitGhost = '';
  ghost.inert = true;
  ghost.removeAttribute('role');
  ghost.removeAttribute('id');
  // Ids inside a drawing stay: its fills point at them.
  ghost.querySelectorAll('[id]:not(svg [id])').forEach((el) => el.removeAttribute('id'));
  document.body.append(ghost);

  const running = ghost.getAnimations?.() ?? [];
  if (running.length === 0) {
    ghost.remove();
    return null;
  }
  copyLiveState(popup, ghost);
  void Promise.allSettled(running.map((animation) => animation.finished)).then(() => ghost.remove());
  return ghost;
};

/**
 * Most popups are taken off the page the moment their parent stops rendering them, which would cut the closing
 * animation. Put the returned ref on the popup and it still glides out.
 */
export const useExitGhost = <T extends HTMLElement>(): RefObject<T | null> => {
  const popup = useRef<T>(null);
  const ghost = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    // Strict mode unmounts and mounts again straight away: nothing left the page, so drop the copy.
    ghost.current?.remove();
    ghost.current = null;
    // Read on the way out, not here: the popup may open long after this component mounts.
    const latest = popup;
    return () => {
      const node = latest.current;
      if (node?.dataset.state === 'open') ghost.current = playExit(node);
    };
  }, []);

  return popup;
};
