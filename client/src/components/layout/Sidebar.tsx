import { memo, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { usePendingVerificationChecklistInstancesQuery } from '../../features/checklist/hook';
import { Link, NavLink, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { Collapse } from '../collapse';
import { useConfirm } from '../confirmDialog';
import { useIsMobile } from '../../lib/useMediaQuery';
import { usePreloadMenu, useWarmLink } from '../../lib/routePrefetch';
import { isAuditTab } from '../../features/checklist/instance/useCadenceTab';
import { useOrgToday } from '../../features/checklist/useOrgToday';
import { useChecklistReportDownload } from '../../features/checklist/report/useChecklistReport';
import { windowFor } from '../../features/dashboard/scorePeriods';
import { formatDayMonthYear } from '../../lib/dateFormat';
import { useSwipeToClose } from '../../lib/useSwipeToClose';
import { useTaskSummaryQuery } from '../../features/tasks/hook';
import { useTicketSummaryQuery } from '../../features/tickets/hook';
import { useTodoSummaryQuery } from '../../features/todo/hook';
import { badgeSummary, settledCounts, useTodayChecklistSummary } from './useNavBadges';
import { SidebarSummaryBadge, type SidebarSummaryData } from './SidebarSummaryBadge';
import { BrandLogo } from '../brandLogo/BrandLogo';
import { NavCountBadge } from './NavCountBadge';
import { NavFlyout } from './NavFlyout';
import { VerifyQueueBadge } from './VerifyQueueBadge';
import { useExpandedGroups } from './useExpandedGroups';
import { NavHighlight } from './NavHighlight';
import { NAV_CHILDREN, NAV_HEADING, NAV_RAIL_LINE, NAV_ROW_BUTTON, NAV_SCROLL, navChild, navIcon, navLink, navRow, type NavRowState } from './navStyles';
import {
  Crown,
  LayoutDashboard,
  LayoutGrid,
  ClipboardList,
  Megaphone,
  CalendarDays,
  CalendarOff,
  Settings,
  TicketCheck,
  ShieldCheck,
  ClipboardCheck,
  ShieldQuestion,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListOrdered,
  Grid3x3,
  BarChart3,
  PieChart,
  ListTodo,
  Plus,
  X,
} from 'lucide-react';

interface NavChild {
  to: string;
  label: string;
  soon?: boolean;
  /** An action instead of a link. `to` is then only a unique key. */
  onSelect?: () => void;
  /** For a page that shares its path with another one, such as a tab. */
  isActive?: (location: { pathname: string; search: string }) => boolean;
}

const FILL_EXPORT_RANGES = [
  { key: 'week', label: 'Export weekly', title: 'Download the weekly report?' },
  { key: 'month', label: 'Export monthly', title: 'Download the monthly report?' },
  { key: 'year', label: 'Export yearly', title: 'Download the yearly report?' },
  { key: 'all', label: 'Export all time', title: 'Download the all-time report?' },
] as const;

interface NavItem {
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
  children?: NavChild[];
  soon?: boolean;
  quickCreateTo?: string;
  /** Text for the quick-create link, singular: "New ticket", not "New Tickets". */
  createLabel?: string;
}

const TASK_CHILDREN: NavChild[] = [
  { to: '/tasks/draft', label: 'Drafts' },
];

const PENDING_APPROVALS_CHILD: NavChild = { to: '/tasks?status=pending_approval', label: 'Pending approvals' };
const SMART_DELEGATIONS_CHILD: NavChild = { to: '/tasks/smart', label: 'Smart' };
const TEAM_DELEGATIONS_CHILD: NavChild = { to: '/tasks/team', label: 'Team' };
const ARCHIVED_DELEGATIONS_CHILD: NavChild = { to: '/tasks/archived', label: 'Archived' };

const REVIEW_QUEUE_CHILD: NavChild = { to: '/checklists/approvals', label: 'To review' };
const CHECKLIST_TEAM_CHILD: NavChild = { to: '/checklists/team', label: 'Team', isActive: (at) => at.pathname === '/checklists/team' && !isAuditTab(at) };
const CHECKLIST_AUDIT_CHILD: NavChild = { to: '/checklists/team?cadence=AUDIT&status=all', label: 'Audit', isActive: isAuditTab };
const CHECKLIST_AUDIT_HISTORY_CHILD: NavChild = { to: '/checklists/audit-history', label: 'Audit history' };
const CHECKLIST_HISTORY_CHILD: NavChild = { to: '/checklists/history', label: 'History' };
const CHECKLIST_WEEKLY_CHILD: NavChild = { to: '/checklists/weekly', label: 'Report' };

const NAV: NavItem[] = [
  { to: '/', icon: LayoutGrid, label: 'Home' },
  { to: '/tasks', icon: ClipboardList, label: 'Delegations', children: TASK_CHILDREN },
  { to: '/tickets', icon: TicketCheck, label: 'Tickets' },
  { to: '/todo', icon: ListTodo, label: 'To-do' },
  { to: '/events', icon: Megaphone, label: 'Events' },
  { to: '/checklists', icon: ClipboardCheck, label: 'Checklists' },
  { to: '/calendar', icon: CalendarDays, label: 'Calendar' },
];

const SETTINGS_ITEM: NavItem = { to: '/settings', icon: Settings, label: 'Settings' };

const formatDay = (day: string) => formatDayMonthYear(new Date(`${day}T00:00:00`));

const isChildActive = (child: NavChild, location: { pathname: string; search: string }) =>
  child.isActive?.(location)
    ?? (child.to.includes('?') ? `${location.pathname}${location.search}` === child.to : location.pathname === child.to);

const RailTip = ({ label, show, children }: { label: string; show: boolean; children: ReactNode }) => !show ? (
  <div className="flex flex-1 min-w-0">{children}</div>
) : (
  <Tooltip delayDuration={0}>
    <TooltipTrigger asChild>
      <div className="flex flex-1 min-w-0">{children}</div>
    </TooltipTrigger>
    {show && (
      <TooltipContent
        side="right"
        sideOffset={12}
        hideArrow
        className="rounded-lg border border-primary-500/30 bg-primary-700 px-3 py-2 text-sm font-semibold text-white shadow-none dark:bg-primary-600"
      >
        {label}
      </TooltipContent>
    )}
  </Tooltip>
);


interface SidebarProps {
  isOpen: boolean;
  user: { id: string; name: string; email: string; role?: string } | null;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
}

const SidebarImpl = ({ isOpen, user, onNavigate, onToggleCollapse }: SidebarProps) => {
  const location = useLocation();
  const warmLink = useWarmLink();
  const isMobile = useIsMobile();
  const swipe = useSwipeToClose(onNavigate);
  const isAdmin = user?.role === 'ADMIN';
  const isPC = user?.role === 'PC';
  const isManager = user?.role === 'MANAGER';
  const isSenior = user?.role === 'SENIOR';
  const isOwner = user?.role === 'OWNER';
  // Checklist-only exports, straight from the sidebar. Each downloads one workbook for its range, once confirmed.
  const confirm = useConfirm();
  const fillToday = useOrgToday();
  const fillDownload = useChecklistReportDownload();
  const fillExportChildren: NavChild[] = FILL_EXPORT_RANGES.map((r) => ({
    to: `/team/fill?export=${r.key}`,
    label: r.label,
    onSelect: async () => {
      const range = r.key === 'all' ? { from: '2000-01-01', to: fillToday } : windowFor(r.key, 0, fillToday);
      const confirmed = await confirm({
        title: r.title,
        description: r.key === 'all'
          ? 'An Excel file with every checklist up to today.'
          : `An Excel file with checklists from ${formatDay(range.from)} to ${formatDay(range.to)}.`,
        confirmLabel: 'Download',
      });
      if (!confirmed) return;
      fillDownload.mutate({ params: { from: range.from, to: range.to, groupBy: 'both' }, format: 'xlsx' });
    },
  }));
  const canBeNamedReviewer = !!user && !isAdmin && !isPC && !isManager && !isSenior && user.role !== 'APPROVAL_MANAGER';
  const { data: reviewQueue } = usePendingVerificationChecklistInstancesQuery(1, canBeNamedReviewer);
  const hasReviewsWaiting = canBeNamedReviewer && (reviewQueue?.pages[0]?.meta?.total ?? 0) > 0;
  const seesSmartDelegations = isAdmin || isPC || isManager;
  const { expandedKeys, toggleExpanded } = useExpandedGroups(
    NAV.find(({ to }) => location.pathname === to || location.pathname.startsWith(`${to}/`))?.to,
  );

  const taskSummary = settledCounts(useTaskSummaryQuery());
  const ticketSummary = settledCounts(useTicketSummaryQuery());
  const todoSummary = settledCounts(useTodoSummaryQuery());
  const checklistSummary = settledCounts(useTodayChecklistSummary());
  const SUMMARY_BY_LABEL: Partial<Record<string, SidebarSummaryData>> = {
    Delegations: taskSummary,
    Tickets: ticketSummary,
    'To-do': todoSummary,
    Checklists: checklistSummary && {
      total: checklistSummary.total,
      newToday: checklistSummary.newToday,
      due: checklistSummary.due,
      overdue: checklistSummary.overdue,
      completed: checklistSummary.completed,
    },
  };

  const navRef = useRef<HTMLElement>(null);
  const [navOverflowsBelow, setNavOverflowsBelow] = useState(false);
  const [navOverflowsAbove, setNavOverflowsAbove] = useState(false);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;

    const checkOverflow = () => {
      setNavOverflowsBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
      setNavOverflowsAbove(el.scrollTop > 4);
    };
    checkOverflow();

    el.addEventListener('scroll', checkOverflow);
    const resizeObserver = new ResizeObserver(checkOverflow);
    resizeObserver.observe(el);
    return () => {
      el.removeEventListener('scroll', checkOverflow);
      resizeObserver.disconnect();
    };
  }, [expandedKeys, isOpen, isMobile]);

  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [location.pathname, location.search, isOpen]);

  const drawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerWasOpen = useRef(false);

  useEffect(() => {
    if (!isMobile) return;
    if (isOpen) {
      drawerWasOpen.current = true;
      closeButtonRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!drawerWasOpen.current) return;
    drawerWasOpen.current = false;
    const focused = document.activeElement;
    if (!focused || focused === document.body || drawerRef.current?.contains(focused)) {
      document.querySelector<HTMLElement>('[data-app-menu-button]')?.focus({ preventScroll: true });
    }
  }, [isOpen, isMobile]);

  const trapDrawerFocus = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab' || !drawerRef.current) return;
    const focusable = Array.from(
      drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.closest('[inert]') && el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const navItems: NavItem[] = (isOwner ? [] : NAV).map((item) => {
    if (item.label === 'Checklists') {
      return {
        ...item,
        ...(isAdmin || isPC ? { quickCreateTo: '/admin/scheduled-checklists/builder', createLabel: 'New checklist' } : {}),
        ...(isAdmin || isPC || isManager || isSenior
          ? { children: [CHECKLIST_TEAM_CHILD, CHECKLIST_AUDIT_CHILD, ...(isAdmin || isPC ? [CHECKLIST_AUDIT_HISTORY_CHILD] : []), CHECKLIST_HISTORY_CHILD, ...(isAdmin || isPC ? [CHECKLIST_WEEKLY_CHILD] : [])] }
          : user?.role === 'APPROVAL_MANAGER' ? { children: [CHECKLIST_TEAM_CHILD, CHECKLIST_AUDIT_CHILD] }
          : hasReviewsWaiting ? { children: [REVIEW_QUEUE_CHILD] } : {}),
      };
    }
    if (item.label === 'Delegations') {
      return {
        ...item,
        quickCreateTo: '/tasks?create=1',
        createLabel: 'New delegation',
        children: [
          ...(seesSmartDelegations ? [SMART_DELEGATIONS_CHILD] : []),
          ...(isPC ? [PENDING_APPROVALS_CHILD] : []),
          ...TASK_CHILDREN,
          ...(isPC || isAdmin ? [TEAM_DELEGATIONS_CHILD, ARCHIVED_DELEGATIONS_CHILD] : []),
        ],
      };
    }
    if (item.label === 'Tickets') {
      return { ...item, quickCreateTo: '/tickets?create=1', createLabel: 'New ticket' };
    }
    if (item.label === 'To-do') {
      return { ...item, quickCreateTo: '/todo?create=1', createLabel: 'New to-do' };
    }
    return item;
  });

  const ownerNavItems: NavItem[] = [
    { to: '/admin/owner', icon: Crown, label: 'Owner view' },
    { to: '/admin', icon: LayoutDashboard, label: 'Overview' },
    { to: '/admin/bi', icon: PieChart, label: 'BI dashboard' },
    { to: '/admin/scores', icon: ListOrdered, label: 'Scores' },
    { to: '/team/fill', icon: Grid3x3, label: 'Checklist fill', children: fillExportChildren },
    { to: '/leave', icon: CalendarOff, label: 'Leave & holidays' },
  ];

  const adminNavItems: NavItem[] = isOwner ? ownerNavItems : [
    ...(isManager || isSenior ? [{ to: '/analytics', icon: BarChart3, label: 'Analytics' }] : []),
    ...(isManager || isSenior ? [{ to: '/team/bi', icon: PieChart, label: 'Team BI' }] : []),
    ...(isManager || isSenior ? [{ to: '/admin/scores', icon: ListOrdered, label: 'Scores' }] : []),
    ...(isManager || isSenior ? [{ to: '/team/fill', icon: Grid3x3, label: 'Checklist fill', children: fillExportChildren }] : []),
    ...(isManager || isSenior ? [{ to: '/tickets/approvals', icon: ShieldQuestion, label: 'Team approvals' }] : []),
    ...(user?.role === 'APPROVAL_MANAGER' || isPC
      ? [{ to: '/verify', icon: ShieldQuestion, label: 'Verification queue' }]
      : []),
    { to: '/leave', icon: CalendarOff, label: 'Leave & holidays' },
  ];
  /** Pinned under the scrolling list, so the way into the admin area never needs a scroll. */
  const footerItems: NavItem[] = [
    ...(isAdmin || isPC ? [{ to: '/admin', icon: ShieldCheck, label: 'Admin area' }] : []),
    SETTINGS_ITEM,
  ];
  const leadsTeam = isManager || isSenior || isAdmin || isPC;

  const topPaths = [...navItems, ...adminNavItems, ...footerItems].map((item) => item.to);
  const matchesPath = (path: string) => location.pathname === path || location.pathname.startsWith(`${path}/`);
  const isShadowed = (to: string) => topPaths.some((path) => path !== to && path.startsWith(`${to}/`) && matchesPath(path));
  const hasMainItems = navItems.length > 0;
  usePreloadMenu(topPaths);

  const NAV_GROUPS: { title: string; paths: readonly string[] }[] = isOwner
    ? [{ title: 'Owner', paths: adminNavItems.map((i) => i.to) }]
    : [
        { title: 'Approvals', paths: ['/tickets/approvals', '/verify'] },
        { title: 'Team', paths: leadsTeam ? ['/analytics', '/team/bi', '/admin/scores', '/team/fill', '/leave'] : ['/analytics', '/team/bi', '/admin/scores', '/team/fill'] },
        ...(leadsTeam ? [] : [{ title: 'Time off', paths: ['/leave'] }]),
      ];

  const handleNavClick = () => {
    if (isMobile) {
      onNavigate?.();
    }
  };

  const renderNavItem = ({ to, icon: Icon, label, children, soon, quickCreateTo, createLabel = `New ${label}` }: NavItem, isDrawer: boolean) => {
    const hasActiveChild = children?.some((child) => !child.soon && isChildActive(child, location)) ?? false;
    const hasChildren = !!children?.length;
    const isExpanded = expandedKeys.has(to);
    const showLabel = isDrawer || isOpen;
    const isHere = hasActiveChild || (to === '/' || isShadowed(to) ? location.pathname === to : matchesPath(to));
    const childIsShown = hasActiveChild && showLabel && isExpanded;
    const state: NavRowState = !isHere ? 'idle' : childIsShown ? 'parent' : 'current';

    if (soon) {
      return (
        <span
          key={to}
          title={!showLabel ? `${label}, coming soon` : undefined}
          className={[
            'flex items-center rounded-xl text-sm font-semibold text-text-muted/60 cursor-not-allowed select-none',
            isDrawer ? 'px-3 py-3' : 'px-3 py-2.5',
            showLabel ? 'justify-between' : 'md:justify-center md:px-0',
          ].join(' ')}
        >
          <span className="flex items-center min-w-0">
            <span className="flex items-center justify-center shrink-0 size-7 text-text-light">
              <Icon size={20} strokeWidth={1.75} />
            </span>
            <span
              className={[
                'truncate leading-none min-w-0 transition-all duration-300 ease-in-out',
                showLabel ? 'max-w-[10rem] opacity-100 ml-3' : 'max-w-0 opacity-0 ml-0',
              ].join(' ')}
            >
              {label}
            </span>
          </span>
          {showLabel && (
            <span className="shrink-0 ml-2 t-meta font-bold capitalize tracking-wide px-2 py-0.5 rounded-lg bg-surface border border-border/60 text-text-muted">
              Soon
            </span>
          )}
        </span>
      );
    }

    const link = (
      <NavLink
        viewTransition
        to={to}
        end={to === '/' || isShadowed(to)}
        aria-current={childIsShown ? 'false' : 'page'}
        onClick={handleNavClick}
        {...warmLink(to)}
        className={navLink(showLabel, isDrawer)}
      >
        <span className={navIcon(state)}>
          <Icon size={20} aria-hidden="true" />
          {!showLabel && SUMMARY_BY_LABEL[label] && (
            <NavCountBadge badge={{ due: SUMMARY_BY_LABEL[label].due, overdue: SUMMARY_BY_LABEL[label].overdue }} className="-top-2 -right-2.5" />
          )}
          {!showLabel && label === 'Verification queue' && <VerifyQueueBadge compact className="-top-2 -right-2.5" />}
        </span>
        <span className={showLabel ? 'line-clamp-2 min-w-0 leading-tight' : 'sr-only'}>{label}</span>
        {SUMMARY_BY_LABEL[label] && badgeSummary(SUMMARY_BY_LABEL[label]) && (
          <span className="sr-only">, {badgeSummary(SUMMARY_BY_LABEL[label])}</span>
        )}
        {label === 'Verification queue' && <VerifyQueueBadge srOnly />}
      </NavLink>
    );

    const createLink = quickCreateTo && showLabel ? (
      <Link
        viewTransition
        to={quickCreateTo}
        onClick={handleNavClick}
        title={createLabel}
        aria-label={createLabel}
        className={cn(NAV_ROW_BUTTON, 'focus-visible:opacity-100 md:pointer-fine:opacity-0 md:pointer-fine:group-focus-within/row:opacity-100 md:pointer-fine:group-hover/row:opacity-100')}
      >
        <Plus size={16} aria-hidden="true" />
      </Link>
    ) : null;

    return (
      <div key={to}>
        {/* An open group keeps its own row in view while its pages scroll, so "Archived" never shows without "Delegations". */}
        <div className={hasChildren && showLabel && isExpanded ? 'sticky top-0 z-20 bg-surface' : undefined}>
        <div data-nav-row={to} className={navRow(state)}>
          {state === 'current' && <NavHighlight />}
          {hasChildren && !showLabel ? (
            <NavFlyout
              label={label}
              headingTo={to}
              items={children.filter((child) => !child.soon).map((child) => ({ ...child, active: isChildActive(child, location) }))}
            >
              {link}
            </NavFlyout>
          ) : (
            <RailTip label={label} show={!showLabel}>{link}</RailTip>
          )}

          {hasChildren && !isDrawer && createLink}

          {showLabel && label === 'Verification queue' && <VerifyQueueBadge />}

          {showLabel && (
            <SidebarSummaryBadge
              to={to}
              onNavigate={handleNavClick}
              label={label}
              data={SUMMARY_BY_LABEL[label]}
              completedLabel={label === 'Tickets' ? 'Closed' : 'Completed'}
            />
          )}

          {/* Every row ends in one slot of the same width, so the counts line up down the menu. */}
          {hasChildren && showLabel && (
            <button
              type="button"
              onClick={() => toggleExpanded(to)}
              aria-label={isExpanded ? `Collapse ${label}` : `Expand ${label}`}
              aria-expanded={isExpanded}
              className={NAV_ROW_BUTTON}
            >
              <ChevronDown size={16} aria-hidden="true" className={cn('transition-transform duration-150 ease-out', isExpanded && 'rotate-180')} />
            </button>
          )}
          {!hasChildren && createLink}
          {!hasChildren && !createLink && showLabel && <span aria-hidden="true" className="size-8 shrink-0 pointer-coarse:size-11" />}
        </div>
        </div>

        {hasChildren && showLabel && (
          <Collapse open={isExpanded}>
            <div className={NAV_CHILDREN}>
              {isDrawer && quickCreateTo && (
                <Link
                  viewTransition
                  to={quickCreateTo}
                  onClick={handleNavClick}
                  className="flex min-h-11 items-center gap-2 rounded-lg px-3 t-meta font-semibold text-primary-700 dark:text-primary-300 outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
                >
                  <Plus size={14} strokeWidth={2.5} aria-hidden />
                  {createLabel}
                </Link>
              )}
              {children!.map((child) => {
                if (child.onSelect) {
                  return (
                    <button
                      key={child.to}
                      type="button"
                      onClick={() => { child.onSelect?.(); handleNavClick(); }}
                      className={cn(navChild(false, isDrawer), 'cursor-pointer text-left')}
                    >
                      {child.label}
                    </button>
                  );
                }

                if (child.soon) {
                  return (
                    <span
                      key={child.to}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 t-meta font-medium text-text-muted/70 cursor-not-allowed select-none ${isDrawer ? 'min-h-11 py-2.5' : 'py-1.5'}`}
                    >
                      {child.label}
                      <span className="t-meta font-bold capitalize tracking-wide px-2 py-0.5 rounded-lg bg-surface border border-border/60 text-text-muted">
                        Soon
                      </span>
                    </span>
                  );
                }

                const isActiveChild = isChildActive(child, location);

                return (
                  <Link
                    viewTransition
                    {...warmLink(child.to)}
                    key={child.to}
                    to={child.to}
                    onClick={handleNavClick}
                    aria-current={isActiveChild ? 'page' : undefined}
                    className={navChild(isActiveChild, isDrawer)}
                  >
                    {isActiveChild && isExpanded && <NavHighlight />}
                    {child.label}
                  </Link>
                );
              })}
            </div>
          </Collapse>
        )}
      </div>
    );
  };

  const renderContent = (isDrawer: boolean) => (
    <div className="flex flex-col gap-3 h-full w-full justify-between">
      <div className="relative flex flex-col gap-3 flex-1 min-h-0 overflow-hidden">
        {isDrawer && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border pb-3">
            <Link to="/" viewTransition onClick={handleNavClick} title="KaryaOS home" className="flex min-h-11 min-w-0 items-center rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40">
              <BrandLogo className="size-9" textClassName="text-xl" />
            </Link>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onNavigate}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-muted outline-none transition-[color,background-color,border-color,scale] duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]"
              aria-label="Close menu"
            >
              <X size={18} aria-hidden="true" />
            </button>
        </div>
        )}

        <div className="relative flex flex-1 min-h-0 flex-col">
        <nav
          ref={navRef}
          aria-label="Main"
          className={cn(NAV_SCROLL, 'scroll-pt-14 pb-4')}
        >
          {(isDrawer || isOpen) && hasMainItems && <p className={NAV_HEADING}>My work</p>}
          {navItems.map((item) => renderNavItem(item, isDrawer))}

          {NAV_GROUPS.map((group) => {
            const items = adminNavItems.filter((item) => group.paths.includes(item.to));
            if (items.length === 0) return null;
            return (
              <div key={group.title} role="group" aria-label={group.title} className={cn('flex flex-col gap-0.5', hasMainItems && (isDrawer || isOpen) && 'pt-4')}>
                {isDrawer || isOpen
                  ? <p className={NAV_HEADING}>{group.title}</p>
                  : hasMainItems && <span aria-hidden="true" className={NAV_RAIL_LINE} />}
                {items.map((item) => renderNavItem(item, isDrawer))}
              </div>
            );
          })}
        </nav>

        {navOverflowsAbove && (
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 z-10 h-6 bg-gradient-to-b from-surface to-transparent pointer-events-none"
          />
        )}

        {navOverflowsBelow && (
          <div
            aria-hidden="true"
            className="absolute bottom-0 inset-x-0 h-12 bg-gradient-to-t from-surface from-35% to-transparent pointer-events-none"
          />
        )}
        </div>
      </div>

      <div className="shrink-0 flex flex-col gap-1 pt-3 border-t border-border">
        {footerItems.map((item) => renderNavItem(item, isDrawer))}
      </div>

    </div>
  );

  return (
    <>
      <div
        onClick={onNavigate}
        aria-hidden="true"
        className={`md:hidden fixed inset-0 z-[45] bg-black/50 motion-safe:backdrop-blur-[2px] touch-manipulation transition-opacity duration-280 ease-out motion-reduce:transition-none ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {isMobile && (
        <aside
          ref={drawerRef}
          inert={!isOpen}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onKeyDown={trapDrawerFocus}
          {...swipe.handlers}
          style={swipe.dragStyle}
          className={`fixed top-0 left-0 z-50 w-[280px] max-w-[85vw] h-dvh flex flex-col rounded-r-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(1.25rem+var(--safe-bottom))] bg-surface border-r border-border transition-[translate] duration-280 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform motion-reduce:transition-none ${
            isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
          }`}
        >
          {renderContent(true)}
        </aside>
      )}

      {!isMobile && (
      <div data-rail="" className="relative shrink-0 h-full z-20">
        {/* The menu's surface and edge. It reaches past the left of the screen, so it can slide without a gap. */}
        <span data-rail-edge="" aria-hidden="true" className="absolute inset-y-0 right-0 w-(--sidebar-width-expanded) border-r border-border bg-surface" />
        <aside
          className={`relative flex flex-col h-full border-r border-transparent overflow-hidden py-4 ${
            isOpen ? 'w-(--sidebar-width-expanded) px-4' : 'w-(--sidebar-width-collapsed) px-3'
          }`}
        >
          {renderContent(false)}
        </aside>

        {onToggleCollapse && (
          <button
            type="button"
            data-rail-edge=""
            onClick={onToggleCollapse}
            aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="absolute top-1/2 right-0 z-30 flex size-6 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface text-text-muted outline-none transition-[color,background-color,border-color,scale] duration-150 ease-out cursor-pointer hover:text-primary-600 hover:border-primary-300 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 after:absolute after:-inset-2.5 after:rounded-full after:content-['']"
          >
            {isOpen ? <ChevronLeft size={16} strokeWidth={2.5} /> : <ChevronRight size={16} strokeWidth={2.5} />}
          </button>
        )}
      </div>
      )}
    </>
  );
};

export const Sidebar = memo(SidebarImpl);