/** The id a question's row carries on the page. */
export const rowDomId = (id: string) => `item-${id}`;

/** Marks the panel that stays at the top while the questions scroll under it. */
export const STICKY_HEAD = { 'data-sticky-head': '' };

/** Scrolls to a question on the page, clear of the panel at the top, and puts the focus on it. */
export const focusRow = (id: string) => {
  const row = document.getElementById(rowDomId(id));
  if (!row) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const head = document.querySelector<HTMLElement>('[data-sticky-head]');
  row.style.scrollMarginTop = `${(head?.offsetHeight ?? 0) + 16}px`;
  row.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  row.focus({ preventScroll: true });
};
