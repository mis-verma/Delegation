/**
 * Everything that opens beside its button (menus, selects, popovers) shares one gap, one edge margin and one motion,
 * and the same layer as modals, so whichever opened last is on top: a menu over its modal, and on phones the sheet a
 * field opens over the filter panel it sits in. A list of options keeps
 * clear of the title and buttons of the modal it opens from (see `placePopup`); other popups are boxed in only by the screen.
 */
export const FLOATING_GAP = 6;
export const FLOATING_EDGE = 12;

export const FLOATING_SURFACE = 'z-[80] rounded-xl border border-border bg-surface outline-none';

/** Grows out of the side nearest its button, and leaves a little faster than it came. */
export const FLOATING_MOTION = [
  'will-change-[transform,opacity] motion-reduce:animate-none',
  'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-97 data-[state=open]:duration-160 data-[state=open]:ease-[cubic-bezier(0.22,1,0.36,1)]',
  'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-97 data-[state=closed]:duration-120 data-[state=closed]:ease-out data-[state=closed]:fill-mode-forwards',
  'data-[side=bottom]:slide-in-from-top-1.5 data-[side=top]:slide-in-from-bottom-1.5 data-[side=left]:slide-in-from-right-1.5 data-[side=right]:slide-in-from-left-1.5',
].join(' ');

/** On a phone the same things rise from the bottom instead: shorter than a full form's sheet, because they open far more often. */
export const SHEET_MOTION = 'max-sm:data-[state=open]:duration-240 max-sm:data-[state=closed]:duration-180';
