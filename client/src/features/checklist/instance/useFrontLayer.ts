import { useEffect, useState } from 'react';

const DIALOG = '[role="dialog"], [role="alertdialog"]';

/**
 * A key that changes when another dialog opens after this one. Only the newest dialog takes taps, so a full-screen
 * dialog that must stay usable, like the alarm, mounts again with the new key and is the newest once more.
 */
export const useFrontLayer = (open: boolean, ownSelector: string): number => {
  const [layer, setLayer] = useState(0);

  useEffect(() => {
    if (!open) return;
    const isAnotherDialog = (node: Node) => {
      if (!(node instanceof Element)) return false;
      const dialog = node.matches(DIALOG) ? node : node.querySelector(DIALOG);
      return !!dialog && !dialog.matches(ownSelector);
    };
    const observer = new MutationObserver((changes) => {
      if (changes.some((change) => [...change.addedNodes].some(isAnotherDialog))) setLayer((n) => n + 1);
    });
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, [open, ownSelector]);

  return layer;
};
