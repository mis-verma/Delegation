import { memo, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { usePendingVerificationChecklistInstancesQuery } from '../../features/checklist/hook';
import { Link, NavLink, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { useIsMobile } from '../../lib/useMediaQuery';
import { usePrefetchRoute } from '../../lib/routePrefetch';
import { useOrgToday } from '../../features/checklist/useOrgToday';
import { useChecklistReportDownload } from '../../features/checklist/report/useChecklistReport';
import { windowFor } from '../../features/dashboard/scorePeriods';
import { useSwipeToClose } from '../../lib/useSwipeToClose';
import { useTaskSummaryQuery } from '../../features/tasks/hook';
import { useTicketSummaryQuery } from '../../features/tickets/hook';
import { useTodoSummaryQuery } from '../../features/todo/hook';
import { badgeSummary, settledCounts, useTodayChecklistSummary } from './useNavBadges';
import { SidebarSummaryBadge, type SidebarSummaryData } from './SidebarSummaryBadge';
import { NavCountBadge } from './NavCountBadge';
import { VerifyQueueBadge } from './VerifyQueueBadge';
import { useExpandedGroups } from './useExpandedGroups';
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
}

const FILL_EXPORT_RANGES = [
  { key: 'week', label: 'Export weekly' },
  { key: 'month', label: 'Export monthly' },
  { key: 'year', label: 'Export yearly' },
  { key: 'all', label: 'Export all time' },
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
const CHECKLIST_TEAM_CHILD: NavChild = { to: '/checklists/team', label: 'Team' };
const CHECKLIST_HISTORY_CHILD: NavChild = { to: '/checklists/history', label: 'History' };
const CHECKLIST_WEEKLY_CHILD: NavChild = { to: '/checklists/weekly', label: 'Report' };

const NAV: NavItem[] = [
  { to: '/', icon: LayoutGrid, label: 'Home' },
  { to: '/tasks', icon: ClipboardList, label: 'Delegations', children: TASK_CHILDREN },
  { to: '/tickets', icon: TicketCheck, label: 'Tickets' },
  { to: '/todo', icon: ListTodo, label: 'To-Do' },
  { to: '/events', icon: Megaphone, label: 'Events' },
  { to: '/checklists', icon: ClipboardCheck, label: 'Checklists' },
  { to: '/calendar', icon: CalendarDays, label: 'Calendar' },
];

const SETTINGS_ITEM: NavItem = { to: '/settings', icon: Settings, label: 'Settings' };

const isChildActive = (child: NavChild, location: { pathname: string; search: string }) =>
  child.to.includes('?')
    ? `${location.pathname}${location.search}` === child.to
    : location.pathname === child.to;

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
  const prefetchRoute = usePrefetchRoute();
  const isMobile = useIsMobile();
  const swipe = useSwipeToClose(onNavigate);
  const isAdmin = user?.role === 'ADMIN';
  const isPC = user?.role === 'PC';
  const isManager = user?.role === 'MANAGER';
  const isSenior = user?.role === 'SENIOR';
  const isOwner = user?.role === 'OWNER';
  // Checklist-only exports, straight from the sidebar. Each downloads one workbook for its range.
  const fillToday = useOrgToday();
  const fillDownload = useChecklistReportDownload();
  const fillExportChildren: NavChild[] = FILL_EXPORT_RANGES.map((r) => ({
    to: `/team/fill?export=${r.key}`,
    label: r.label,
    onSelect: () => {
      const range = r.key === 'all' ? { from: '2000-01-01', to: fillToday } : windowFor(r.key, 0, fillToday);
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
    'To-Do': todoSummary,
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
          ? { children: isManager || isSenior ? [CHECKLIST_TEAM_CHILD, CHECKLIST_HISTORY_CHILD] : [CHECKLIST_TEAM_CHILD, CHECKLIST_HISTORY_CHILD, CHECKLIST_WEEKLY_CHILD] }
          : user?.role === 'APPROVAL_MANAGER' ? { children: [CHECKLIST_TEAM_CHILD] }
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
          ...(isPC ? [] : TASK_CHILDREN),
          ...(isPC || isAdmin ? [TEAM_DELEGATIONS_CHILD] : []),
          ...(isAdmin ? [ARCHIVED_DELEGATIONS_CHILD] : []),
        ],
      };
    }
    if (item.label === 'Tickets') {
      return { ...item, quickCreateTo: '/tickets?create=1', createLabel: 'New ticket' };
    }
    if (item.label === 'To-Do') {
      return { ...item, quickCreateTo: '/todo?create=1', createLabel: 'New to-do' };
    }
    return item;
  });

  const ownerNavItems: NavItem[] = [
    { to: '/admin/owner', icon: Crown, label: 'Owner view' },
    { to: '/admin', icon: LayoutDashboard, label: 'Overview' },
    { to: '/admin/bi', icon: PieChart, label: 'BI Dashboard' },
    { to: '/admin/scores', icon: ListOrdered, label: 'Scores' },
    { to: '/team/fill', icon: Grid3x3, label: 'Checklist Fill', children: fillExportChildren },
    { to: '/leave', icon: CalendarOff, label: 'Leave & holidays' },
  ];

  const adminNavItems: NavItem[] = isOwner ? ownerNavItems : [
    ...(isManager || isSenior ? [{ to: '/analytics', icon: BarChart3, label: 'Analytics' }] : []),
    ...(isManager || isSenior ? [{ to: '/team/bi', icon: PieChart, label: 'Team BI' }] : []),
    ...(isManager || isSenior ? [{ to: '/admin/scores', icon: ListOrdered, label: 'Scores' }] : []),
    ...(isManager || isSenior ? [{ to: '/team/fill', icon: Grid3x3, label: 'Checklist Fill', children: fillExportChildren }] : []),
    ...(isManager || isSenior ? [{ to: '/tickets/approvals', icon: ShieldQuestion, label: 'Team approvals' }] : []),
    ...(user?.role === 'APPROVAL_MANAGER'
      ? [{ to: '/verify', icon: ShieldQuestion, label: 'Verification Queue' }]
      : []),
    { to: '/leave', icon: CalendarOff, label: 'Leave & holidays' },
    ...(isAdmin || isPC ? [{ to: '/admin', icon: ShieldCheck, label: 'Overview' }] : []),
  ];
  const leadsTeam = isManager || isSenior || isAdmin || isPC;

  const topPaths = [...navItems, ...adminNavItems, SETTINGS_ITEM].map((item) => item.to);
  const matchesPath = (path: string) => location.pathname === path || location.pathname.startsWith(`${path}/`);
  const isShadowed = (to: string) => topPaths.some((path) => path !== to && path.startsWith(`${to}/`) && matchesPath(path));
  const hasMainItems = navItems.length > 0;

  const NAV_GROUPS: { title: string; paths: readonly string[] }[] = isOwner
    ? [{ title: 'Owner', paths: adminNavItems.map((i) => i.to) }]
    : [
        { title: 'Approvals', paths: ['/tickets/approvals', '/verify'] },
        { title: 'Team', paths: leadsTeam ? ['/analytics', '/team/bi', '/admin/scores', '/team/fill', '/leave'] : ['/analytics', '/team/bi', '/admin/scores', '/team/fill'] },
        ...(leadsTeam ? [] : [{ title: 'Time off', paths: ['/leave'] }]),
        { title: 'Admin', paths: ['/admin'] },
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
    const entranceProps = {
      className: 'animate-in fade-in duration-150 ease-out motion-reduce:animate-none',
      style: { animationFillMode: 'backwards' as const },
    };

    if (soon) {
      return (
        <span
          key={to}
          title={!showLabel ? `${label}, coming soon` : undefined}
          className={[
            'flex items-center rounded-xl text-sm font-semibold text-text-muted/60 cursor-not-allowed select-none',
            isDrawer ? 'px-3 py-3' : 'px-3 py-2.5',
            showLabel ? 'justify-between' : 'md:justify-center md:px-0',
            entranceProps.className,
          ].join(' ')}
          style={entranceProps.style}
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
            <span className="shrink-0 ml-2 t-meta font-bold capitalize tracking-wide px-2 py-0.5 rounded-full bg-surface-hover/80 border border-border text-text-muted">
              Soon
            </span>
          )}
        </span>
      );
    }

    const createLink = quickCreateTo && showLabel ? (
      <NavLink
        viewTransition
        to={quickCreateTo}
        onClick={handleNavClick}
        title={createLabel}
        aria-label={createLabel}
        className={cn(NAV_ROW_BUTTON, 'focus-visible:opacity-100 md:pointer-fine:opacity-0 md:pointer-fine:group-focus-within/row:opacity-100 md:pointer-fine:group-hover/row:opacity-100')}
      >
        <Plus size={16} aria-hidden="true" />
      </NavLink>
    ) : null;

    return (
      <div key={to} className={entranceProps.className} style={entranceProps.style}>
        {/* An open group keeps its own row in view while its pages scroll, so "Archived" never shows without "Delegations". */}
        <div className={hasChildren && showLabel && isExpanded ? 'sticky top-0 z-20 bg-surface' : undefined}>
        <div className={navRow(state)}>
          <RailTip label={label} show={!showLabel}>
          <NavLink
            viewTransition
            to={to}
            end={to === '/' || isShadowed(to)}
            aria-current={childIsShown ? 'false' : 'page'}
            onClick={handleNavClick}
            onMouseEnter={() => prefetchRoute(to)}
            onFocus={() => prefetchRoute(to)}
            onTouchStart={() => prefetchRoute(to)}
            className={navLink(showLabel, isDrawer)}
          >
            <span className={navIcon(state)}>
              <Icon size={20} aria-hidden="true" />
              {!showLabel && SUMMARY_BY_LABEL[label] && (
                <NavCountBadge badge={{ due: SUMMARY_BY_LABEL[label].due, overdue: SUMMARY_BY_LABEL[label].overdue }} className="-top-2 -right-2.5" />
              )}
              {!showLabel && label === 'Verification Queue' && <VerifyQueueBadge compact className="-top-2 -right-2.5" />}
            </span>
            <span className={showLabel ? 'line-clamp-2 min-w-0 leading-tight' : 'sr-only'}>{label}</span>
            {SUMMARY_BY_LABEL[label] && badgeSummary(SUMMARY_BY_LABEL[label]) && (
              <span className="sr-only">, {badgeSummary(SUMMARY_BY_LABEL[label])}</span>
            )}
            {label === 'Verification Queue' && <VerifyQueueBadge srOnly />}
          </NavLink>
          </RailTip>

          {hasChildren && !isDrawer && createLink}

          {showLabel && label === 'Verification Queue' && <VerifyQueueBadge />}

          {showLabel && (
            <SidebarSummaryBadge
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
          <div
            inert={!isExpanded}
            aria-hidden={!isExpanded}
            className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
              isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="min-h-0">
              <div className={NAV_CHILDREN}>
                {isDrawer && quickCreateTo && (
                  <NavLink
                    viewTransition
                    to={quickCreateTo}
                    onClick={handleNavClick}
                    className="flex min-h-11 items-center gap-2 rounded-lg px-3 t-meta font-semibold text-primary-700 dark:text-primary-300 outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
                  >
                    <Plus size={14} strokeWidth={2.5} aria-hidden />
                    {createLabel}
                  </NavLink>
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
                        <span className="t-meta font-bold capitalize tracking-wide px-2 py-0.5 rounded-full bg-surface-hover/80 border border-border text-text-muted">
                          Soon
                        </span>
                      </span>
                    );
                  }

                  const isActiveChild = isChildActive(child, location);

                  return (
                    <Link
                      viewTransition
                      key={child.to}
                      to={child.to}
                      onClick={handleNavClick}
                      aria-current={isActiveChild ? 'page' : undefined}
                      className={navChild(isActiveChild, isDrawer)}
                    >
                      {child.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderContent = (isDrawer: boolean) => (
    <div className="flex flex-col gap-3 h-full w-full justify-between">
      <div className="relative flex flex-col gap-3 flex-1 min-h-0 overflow-hidden">
        {isDrawer && (
        <div className="flex items-center justify-between px-3 shrink-0">
          {hasMainItems ? <p className="t-meta font-semibold text-text-light">My work</p> : <span aria-hidden="true" />}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onNavigate}
            className="flex items-center justify-center size-11 rounded-full text-text-muted outline-none hover:text-text hover:bg-surface-hover transition-colors focus-visible:ring-2 focus-visible:ring-primary-500/40"
            aria-label="Close menu"
          >
            <X size={18} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        )}

        <div className="relative flex flex-1 min-h-0 flex-col">
        <nav
          ref={navRef}
          aria-label="Main"
          className={cn(NAV_SCROLL, 'scroll-pt-14 pb-4')}
        >
          {!isDrawer && isOpen && hasMainItems && <p className={NAV_HEADING}>My work</p>}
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
            className="absolute bottom-0 inset-x-0 h-6 bg-gradient-to-t from-surface to-transparent pointer-events-none"
          />
        )}
        </div>
      </div>

      <div className="shrink-0 flex flex-col gap-1 pt-3 border-t border-border">
        {renderNavItem(SETTINGS_ITEM, isDrawer)}
      </div>

    </div>
  );

  return (
    <>
      <div
        onClick={onNavigate}
        aria-hidden="true"
        className={`md:hidden fixed inset-0 z-[45] bg-black/50 motion-safe:backdrop-blur-[2px] touch-manipulation transition-opacity duration-200 ease-out motion-reduce:transition-none ${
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
          className={`fixed top-0 left-0 z-50 w-[280px] max-w-[85vw] h-dvh flex flex-col rounded-r-3xl px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] bg-surface border-r border-border transition-[translate] duration-200 ease-out will-change-transform motion-reduce:transition-none ${
            isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
          }`}
        >
          {renderContent(true)}
        </aside>
      )}

      {!isMobile && (
      <div className="relative shrink-0 h-full z-20 p-3">
        <aside
          className={`flex flex-col h-full rounded-2xl border border-border overflow-hidden py-5 bg-surface transition-[width,padding] duration-300 ease-out motion-reduce:transition-none ${
            isOpen ? 'w-(--sidebar-width-expanded) px-4' : 'w-(--sidebar-width-collapsed) px-3'
          }`}
        >
          {renderContent(false)}
        </aside>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="absolute top-1/2 right-3 z-30 flex size-6 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface text-text-muted outline-none transition-colors duration-150 ease-out cursor-pointer hover:text-primary-600 hover:border-primary-300 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 after:absolute after:-inset-2.5 after:rounded-full after:content-['']"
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