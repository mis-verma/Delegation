import type { MouseEvent } from 'react';
import { CARD_CLASS } from '@/components/card';

/** As many as fit, five at most. It follows the room there is, so folding the side menu adds a column. */
export const CHECKLIST_CARD_GRID = 'grid grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(max(13rem,(100%-3.1rem)/5),1fr))] sm:gap-3';

/** A checklist in the card view: one short row on phones, a small card from `sm` up, so four rows fit on a screen. */
export const CHECKLIST_CARD_CLASS = `${CARD_CLASS} relative flex h-full cursor-pointer items-center gap-2 border border-transparent py-2.5 pl-3 pr-1.5 sm:flex-col sm:items-stretch sm:gap-1.5 sm:p-3 `
  // Press feedback only when the card itself is pressed (its stretched title button), never when a control on it is.
  + 'transition-[border-color,background-color,transform] duration-200 ease-out hover:border-primary-500/40 has-[[data-card-open]:active]:scale-[0.985]';

export const CHECKLIST_CARD_TITLE_CLASS = 'min-w-0 cursor-pointer break-words text-left t-card font-display font-bold leading-snug outline-none line-clamp-2 sm:text-sm sm:leading-snug '
  + 'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/40';

/** A card with a next step to take: on phones that button goes under the name, so neither is squeezed. */
export const CHECKLIST_DRAFT_CARD = {
  card: 'max-sm:flex-col max-sm:items-stretch max-sm:py-3 max-sm:pr-3',
  top: 'max-sm:min-h-7 max-sm:pr-10',
  /** The button is taller than a line of text, so it takes back the difference and the card stays as tall as the rest. */
  foot: 'sm:*:[button]:-my-1 sm:*:[button]:h-8 sm:pointer-coarse:*:[button]:my-0 sm:pointer-coarse:*:[button]:h-11',
  corner: 'max-sm:absolute max-sm:right-1 max-sm:top-1',
} as const;

/** The one thing to do next on a card that is not running yet. */
export const CHECKLIST_CARD_ACTION_CLASS = `relative z-10 inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-primary-500/10 px-3.5 t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:bg-primary-500/20 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-11 dark:text-primary-300`;

/**
 * The title's stretched ::after is meant to cover the card, but phone browsers send a tap on the footer text to that
 * text instead, so the card opens nothing. This handles taps on the card itself; the title button stays the keyboard path.
 * Taps on the menu and other controls are theirs, and clicks from portals (menu items, dialogs) are ignored.
 */
export const onCardPress = (run: () => void) => (e: MouseEvent<HTMLLIElement>) => {
  const target = e.target as HTMLElement;
  if (!e.currentTarget.contains(target) || target.closest('button, a, input, label, [role="switch"], [role="menuitem"]')) return;
  run();
};
