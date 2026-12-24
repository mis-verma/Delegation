export type PageSlide = 'forward' | 'back';

/** In the order they sit in the bottom bar: a tab further right slides in from the right. */
export const TAB_PATHS: readonly string[] = [
  '/',
  '/tickets',
  '/tasks',
  '/todo',
  '/checklists',
  // My own and My team are one page with a toggle, so the team view is a tab too, not a run detail.
  '/checklists/team',
  '/verify',
  '/admin/owner',
  '/admin',
  '/admin/scores',
  '/team/fill',
];

const NOT_DETAIL = new Set(['/checklists/approvals', '/checklists/history', '/checklists/weekly', '/checklists/team']);

const segments = (pathname: string) => pathname.split('/').filter(Boolean);

export const depthOf = (pathname: string) => (pathname === '/' ? 1 : segments(pathname).length);

export const isTabPath = (pathname: string) => TAB_PATHS.includes(pathname);

/** Which way the pages move. `popped` is a step back through history. */
export const slideBetween = (from: string, to: string, popped = false): PageSlide => {
  if (isTabPath(from) && isTabPath(to)) return TAB_PATHS.indexOf(to) > TAB_PATHS.indexOf(from) ? 'forward' : 'back';
  if (popped) return 'back';
  const deeper = depthOf(to) - depthOf(from);
  if (deeper !== 0) return deeper > 0 ? 'forward' : 'back';
  return isTabPath(to) ? 'back' : 'forward';
};

export const isRunDetailPath = (pathname: string) => /^\/checklists\/[^/]+$/.test(pathname) && !NOT_DETAIL.has(pathname);

export const hasBackArrow = (pathname: string) => segments(pathname).length > 1 && !isTabPath(pathname);

export const parentPath = (pathname: string) => {
  const parts = segments(pathname).slice(0, -1);
  if (parts.length === 0 || (parts.length === 1 && parts[0] === 'admin')) return '/';
  return `/${parts.join('/')}`;
};

const memory = new Map<string, number>();

export const rememberScroll = (pathname: string, top: number) => {
  if (isTabPath(pathname)) memory.set(pathname, top);
};

export const recalledScroll = (pathname: string) => (isTabPath(pathname) ? memory.get(pathname) ?? 0 : 0);

export const SCROLL_TOP_EVENT = 'karya:scroll-top';
