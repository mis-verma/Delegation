export const SHEET_STEPS = ['upload', 'review', 'schedule', 'done'] as const;
export type SheetStep = (typeof SHEET_STEPS)[number];

/** One step scrolls as one page. */
export const STEP_SCROLL = 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-5 custom-scrollbar';

/** Brings a field to the middle of its step and focuses it. Only the step scrolls: scrollIntoView would drag the whole sheet along. */
export const showInStep = (id: string | null) => {
  const field = id ? document.getElementById(id) : null;
  const step = field?.closest('.overflow-y-auto');
  if (!field || !step) return;
  const middle = (el: Element) => { const { top, height } = el.getBoundingClientRect(); return top + height / 2; };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  step.scrollBy({ top: middle(field) - middle(step), behavior: calm ? 'auto' : 'smooth' });
  field.focus({ preventScroll: true });
};
