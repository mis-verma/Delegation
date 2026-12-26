const PAGE_LABELS: { pattern: RegExp; label: string }[] = [
  { pattern: /^\/$/, label: 'Home' },
  { pattern: /^\/tasks\/smart/, label: 'Smart delegations' },
  { pattern: /^\/tasks/, label: 'Delegations' },
  { pattern: /^\/tickets\/approvals/, label: 'Team approvals' },
  { pattern: /^\/tickets/, label: 'Tickets' },
  { pattern: /^\/todo/, label: 'To-Do' },
  { pattern: /^\/work/, label: 'Work list' },
  { pattern: /^\/events/, label: 'Events' },
  { pattern: /^\/checklists\/team/, label: 'Team checklists' },
  { pattern: /^\/checklists\/history/, label: 'Checklist history' },
  { pattern: /^\/checklists\/approvals/, label: 'Approvals' },
  { pattern: /^\/checklists\/weekly/, label: 'Checklist report' },
  { pattern: /^\/checklists/, label: 'Checklists' },
  { pattern: /^\/projects/, label: 'Projects' },
  { pattern: /^\/leave/, label: 'Leave and holidays' },
  { pattern: /^\/notifications/, label: 'Notifications' },
  { pattern: /^\/calendar/, label: 'Calendar' },
  { pattern: /^\/settings/, label: 'Settings' },
  { pattern: /^\/analytics/, label: 'Analytics' },
  { pattern: /^\/verify/, label: 'Verification Queue' },
  { pattern: /^\/team\/fill/, label: 'Checklist Fill' },
  { pattern: /^\/team\/bi(\/|$)/, label: 'Team BI' },
  { pattern: /^\/team/, label: 'Team Overview' },
  { pattern: /^\/admin\/owner/, label: 'Owner view' },
  { pattern: /^\/admin\/?$/, label: 'Overview' },
  { pattern: /^\/admin\/bi(\/|$)/, label: 'BI Dashboard' },
  { pattern: /^\/admin\/(scores|data-check)/, label: 'Scores' },
  { pattern: /^\/admin\/reports\/checklists/, label: 'Checklist submissions' },
  { pattern: /^\/admin/, label: 'Admin' },
];

export const getPageLabel = (pathname: string): string | undefined => PAGE_LABELS.find((p) => p.pattern.test(pathname))?.label;

const OWN_BREADCRUMB_AREAS = /^\/(admin|settings)(\/|$)/;

export const getPageTrail = (pathname: string): { label: string; to?: string }[] | null => {
  if (OWN_BREADCRUMB_AREAS.test(pathname)) return null;
  const label = getPageLabel(pathname);
  return label && label !== 'Home' ? [{ label: 'Home', to: '/' }, { label }] : null;
};
