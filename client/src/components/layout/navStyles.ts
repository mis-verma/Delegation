import { cn } from '@/lib/utils';

/** One look for both side menus (main and admin): plain icons, one highlight for the current page, space instead of lines. */

const ACTIVE = 'bg-primary-500/10 font-semibold text-primary-700 dark:bg-primary-500/15 dark:text-primary-200';

/** `current` is the page on screen. `parent` holds the open sub-page, which carries the highlight itself. */
export type NavRowState = 'current' | 'parent' | 'idle';

/** The whole row, link and buttons together, so the highlight never stops halfway. */
export const navRow = (state: NavRowState) =>
  cn(
    'group/row flex items-center rounded-lg transition-colors duration-150 ease-out',
    state === 'current' && ACTIVE,
    state === 'parent' && 'font-semibold text-text hover:bg-surface-hover',
    state === 'idle' && 'font-medium text-text-secondary hover:bg-surface-hover hover:text-text',
  );

export const navLink = (labelled: boolean, drawer: boolean) =>
  cn(
    'relative flex min-w-0 flex-1 items-center rounded-lg text-sm outline-none pointer-coarse:min-h-11 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
    drawer ? 'min-h-11' : 'min-h-10',
    labelled ? 'gap-3 px-3' : 'px-3.25',
  );

export const navIcon = (state: NavRowState) =>
  cn('relative flex size-5 shrink-0 items-center justify-center', state !== 'idle' ? 'text-primary-700 dark:text-primary-200' : 'text-text-muted');

export const NAV_HEADING = 'px-3 pb-1 t-meta font-semibold text-text-light';

export const NAV_RAIL_LINE = 'mx-auto my-2 h-px w-6 shrink-0 bg-border';

export const NAV_CHILDREN = 'ml-5.5 flex flex-col gap-0.5 border-l border-border py-1 pl-3';

export const navChild = (active: boolean, drawer: boolean) =>
  cn(
    'flex min-w-0 items-center rounded-lg px-3 t-meta outline-none transition-colors duration-150 pointer-coarse:min-h-11 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
    drawer ? 'min-h-11' : 'min-h-8',
    active ? ACTIVE : 'font-medium text-text-secondary hover:bg-surface-hover hover:text-text',
  );

export const NAV_ROW_BUTTON =
  'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-[color,opacity] duration-150 pointer-coarse:size-11 hover:text-text focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40';

export const NAV_SCROLL = 'flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain no-scrollbar';
