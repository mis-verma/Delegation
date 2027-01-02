/** Three cards a row, four on wide screens. Roles, Ticket categories and other lists of records use it. */
export const COMPACT_GRID = 'grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 min-[112rem]:grid-cols-4';

/** Small cards: as many as fit, five at most. It follows the room there is, so folding the side menu adds a column. */
export const SMALL_CARD_GRID = 'grid grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(max(13rem,(100%-3.1rem)/5),1fr))] sm:gap-3';

/** The name on a card that does not open anything. */
export const COMPACT_CARD_NAME = 'line-clamp-2 max-w-full break-words text-left t-card font-display font-bold leading-snug tracking-tight';

/** Put on the card's one main button or link: it covers the whole card, so a tap anywhere opens it. */
export const COMPACT_CARD_TITLE =
  'line-clamp-2 max-w-full cursor-pointer break-words text-left t-card font-display font-bold leading-snug tracking-tight outline-none transition-colors duration-150 after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500/50';

/** One button or link in the card's bottom row. */
export const COMPACT_CARD_ACTION =
  'relative z-10 flex h-11 min-w-0 items-center justify-center gap-1.5 px-2 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 cursor-pointer hover:bg-surface-hover hover:text-text active:bg-surface-active focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-text-muted';
