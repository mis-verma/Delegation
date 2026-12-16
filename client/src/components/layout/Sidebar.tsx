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
  tint?: string;
}

const TASK_CHILDREN: NavChild[] = [
  { to: '/tasks/draft', label: 'Draft Delegations' },
];

const PENDING_APPROVALS_CHILD: NavChild = { to: '/tasks?status=pending_approval', label: 'Pending Approvals' };
const SMART_DELEGATIONS_CHILD: NavChild = { to: '/tasks/smart', label: 'Smart Delegations' };
const TEAM_DELEGATIONS_CHILD: NavChild = { to: '/tasks/team', label: 'Team Delegations' };
const ARCHIVED_DELEGATIONS_CHILD: NavChild = { to: '/tasks/archived', label: 'Archived' };

const REVIEW_QUEUE_CHILD: NavChild = { to: '/checklists/approvals', label: 'To review' };
const CHECKLIST_TEAM_CHILD: NavChild = { to: '/checklists/team', label: 'Team' };
const CHECKLIST_HISTORY_CHILD: NavChild = { to: '/checklists/history', label: 'History' };
const CHECKLIST_WEEKLY_CHILD: NavChild = { to: '/checklists/weekly', label: 'Report' };

const NAV: NavItem[] = [
  { to: '/', icon: LayoutGrid, label: 'Home', tint: 'primary' },
  { to: '/tasks', icon: ClipboardList, label: 'Delegation', children: TASK_CHILDREN, tint: 'info' },
  { to: '/tickets', icon: TicketCheck, label: 'Tickets', tint: 'coral' },
  { to: '/todo', icon: ListTodo, label: 'To-Do', tint: 'success' },
  { to: '/events', icon: Megaphone, label: 'Events', tint: 'warning' },
  { to: '/checklists', icon: ClipboardCheck, label: 'Checklists', tint: 'primary' },
  { to: '/calendar', icon: CalendarDays, label: 'Calendar', tint: 'coral' },
];

const SETTINGS_ITEM: NavItem = { to: '/settings', icon: Settings, label: 'Settings', tint: 'neutral' };

const TINTS: Record<string, { idle: string; active: string }> = {
  primary: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
  info: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
  coral: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
  success: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
  warning: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
  danger: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
  neutral: { idle: 'bg-primary-500/10 text-primary-600 dark:text-primary-300', active: 'from-primary-800 to-primary-800' },
};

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
    Delegation: taskSummary,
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
        ...(isAdmin || isPC ? { quickCreateTo: '/admin/scheduled-checklists/builder' } : {}),
        ...(isAdmin || isPC || isManager || isSenior
          ? { children: isManager || isSenior ? [CHECKLIST_TEAM_CHILD, CHECKLIST_HISTORY_CHILD] : [CHECKLIST_TEAM_CHILD, CHECKLIST_HISTORY_CHILD, CHECKLIST_WEEKLY_CHILD] }
          : user?.role === 'APPROVAL_MANAGER' ? { children: [CHECKLIST_TEAM_CHILD] }
          : hasReviewsWaiting ? { children: [REVIEW_QUEUE_CHILD] } : {}),
      };
    }
    if (item.label === 'Delegation') {
      return {
        ...item,
        quickCreateTo: '/tasks?create=1',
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
      return { ...item, quickCreateTo: '/tickets?create=1' };
    }
    if (item.label === 'To-Do') {
      return { ...item, quickCreateTo: '/todo?create=1' };
    }
    return item;
  });

  const ownerNavItems: NavItem[] = [
    { to: '/admin/owner', icon: Crown, label: 'Owner view', tint: 'primary' },
    { to: '/admin', icon: LayoutDashboard, label: 'Overview', tint: 'info' },
    { to: '/admin/scores', icon: ListOrdered, label: 'Scores', tint: 'warning' },
    { to: '/team/fill', icon: Grid3x3, label: 'Checklist Fill', tint: 'success', children: fillExportChildren },
    { to: '/leave', icon: CalendarOff, label: 'Leave & holidays', tint: 'success' },
  ];

  const adminNavItems: NavItem[] = isOwner ? ownerNavItems : [
    ...(isManager || isSenior ? [{ to: '/analytics', icon: BarChart3, label: 'Analytics', tint: 'info' }] : []),
    ...(isManager || isSenior ? [{ to: '/admin/scores', icon: ListOrdered, label: 'Scores', tint: 'warning' }] : []),
    ...(isManager || isSenior ? [{ to: '/team/fill', icon: Grid3x3, label: 'Checklist Fill', tint: 'success', children: fillExportChildren }] : []),
    ...(isManager || isSenior ? [{ to: '/tickets/approvals', icon: ShieldQuestion, label: 'Team approvals', tint: 'coral' }] : []),
    ...(user?.role === 'APPROVAL_MANAGER'
      ? [{ to: '/verify', icon: ShieldQuestion, label: 'Verification Queue', tint: 'coral' }]
      : []),
    { to: '/leave', icon: CalendarOff, label: 'Leave & holidays', tint: 'success' },
    ...(isAdmin || isPC ? [{ to: '/admin', icon: ShieldCheck, label: 'Overview', tint: 'danger' }] : []),
  ];
  const leadsTeam = isManager || isSenior || isAdmin || isPC;

  const topPaths = [...navItems, ...adminNavItems, SETTINGS_ITEM].map((item) => item.to);
  const matchesPath = (path: string) => location.pathname === path || location.pathname.startsWith(`${path}/`);
  const isShadowed = (to: string) => topPaths.some((path) => path !== to && path.startsWith(`${to}/`) && matchesPath(path));
  const hasMainItems = navItems.length > 0;

  const NAV_GROUPS: { title: string; paths: readonly string[]; dot?: boolean }[] = isOwner
    ? [{ title: 'Owner', paths: adminNavItems.map((i) => i.to), dot: true }]
    : [
        { title: 'Approvals', paths: ['/tickets/approvals', '/verify'] },
        { title: 'Team', paths: leadsTeam ? ['/analytics', '/admin/scores', '/team/fill', '/leave'] : ['/analytics', '/admin/scores', '/team/fill'] },
        ...(leadsTeam ? [] : [{ title: 'Time off', paths: ['/leave'] }]),
        { title: 'Admin', paths: ['/admin'], dot: true },
      ];

  const handleNavClick = () => {
    if (isMobile) {
      onNavigate?.();
    }
  };

  const renderNavItem = ({ to, icon: Icon, label, children, soon, quickCreateTo, tint = 'primary' }: NavItem, isDrawer: boolean) => {
    const hasActiveChild = children?.some((child) => !child.soon && isChildActive(child, location)) ?? false;
    const hasChildren = !!children?.length;
    const isExpanded = expandedKeys.has(to);
    const showLabel = isDrawer || isOpen;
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

    return (
      <div key={to} className={entranceProps.className} style={entranceProps.style}>
        <div
          className={[
            'group/row flex items-center gap-1.5 pointer-coarse:gap-2 rounded-xl transition-colors duration-150 ease-out',
            showLabel
              ? hasActiveChild
                ? 'bg-primary-50 dark:bg-primary-500/15'
                : 'has-[a[aria-current=page]]:bg-primary-50 dark:has-[a[aria-current=page]]:bg-primary-500/15'
              : '',
          ].join(' ')}
        >
          <RailTip label={label} show={!showLabel}>
          <NavLink
            viewTransition
            to={to}
            end={to === '/' || isShadowed(to)}
            aria-current={hasActiveChild && showLabel && isExpanded ? 'false' : 'page'}
            onClick={handleNavClick}
            onMouseEnter={() => prefetchRoute(to)}
            onFocus={() => prefetchRoute(to)}
            onTouchStart={() => prefetchRoute(to)}
            className={({ isActive }) =>
              [
                'group/link relative flex flex-1 min-w-0 items-center rounded-xl text-sm outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
                isDrawer ? 'px-3 py-3' : 'px-2.5 py-1.5',
                showLabel ? 'justify-start' : 'md:justify-center md:px-0',
                isActive || hasActiveChild
                  ? cn('text-primary-700 dark:text-primary-300 font-semibold', !showLabel && 'bg-primary-50 dark:bg-primary-500/15')
                  : 'text-text-secondary font-medium hover:bg-surface-hover hover:text-text',
              ].join(' ')
            }
          >
            {({ isActive }) => (
              <>
                {!showLabel && (isActive || hasActiveChild) && (
                  <span aria-hidden="true" className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-gold" />
                )}
                <span
                  className={[
                    'relative z-10 flex items-center justify-center shrink-0 size-9 rounded-xl transition-[background-color,color,transform] duration-150 group-active/link:scale-95 motion-reduce:group-active/link:scale-100',
                    isActive || hasActiveChild ? `bg-linear-to-br ${(TINTS[tint] ?? TINTS.primary).active} text-white` : (TINTS[tint] ?? TINTS.primary).idle,
                  ].join(' ')}
                >
                  <Icon
                    size={19}
                    strokeWidth={isActive || hasActiveChild ? 2.4 : 2}
                    className="transition-transform duration-200 group-hover/link:scale-105"
                  />
                  {!showLabel && SUMMARY_BY_LABEL[label] && (
                    <NavCountBadge badge={{ due: SUMMARY_BY_LABEL[label].due, overdue: SUMMARY_BY_LABEL[label].overdue }} className="-top-1 -right-1" />
                  )}
                  {!showLabel && label === 'Verification Queue' && <VerifyQueueBadge compact />}
                </span>
                <span
                  className={[
                    'relative z-10 min-w-0 transition-all duration-300 ease-in-out',
                    showLabel ? `line-clamp-2 leading-tight ${isDrawer ? 'break-normal' : 'break-words'}` : 'truncate leading-none',
                    showLabel ? `${isDrawer ? 'max-w-none' : 'max-w-[11rem]'} opacity-100 ml-3` : 'max-w-0 opacity-0 ml-0',
                  ].join(' ')}
                >
                  {label}
                </span>
                {SUMMARY_BY_LABEL[label] && badgeSummary(SUMMARY_BY_LABEL[label]) && (
                  <span className="sr-only">, {badgeSummary(SUMMARY_BY_LABEL[label])}</span>
                )}
                {label === 'Verification Queue' && <VerifyQueueBadge srOnly />}
              </>
            )}
          </NavLink>
          </RailTip>

          {showLabel && label === 'Verification Queue' && <VerifyQueueBadge />}

          {showLabel && (
            <SidebarSummaryBadge
              label={label}
              data={SUMMARY_BY_LABEL[label]}
              completedLabel={label === 'Tickets' ? 'Closed' : 'Completed'}
            />
          )}

          {!hasChildren && showLabel && !isDrawer && <span aria-hidden="true" className="shrink-0 size-8 pointer-coarse:size-11" />}

          {hasChildren && showLabel && (
            <button
              type="button"
              onClick={() => toggleExpanded(to)}
              aria-label={isExpanded ? `Collapse ${label}` : `Expand ${label}`}
              aria-expanded={isExpanded}
              className="shrink-0 flex items-center justify-center size-8 pointer-coarse:size-11 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50"
            >
              <ChevronDown
                size={16}
                strokeWidth={2.5}
                className={`transition-transform duration-300 ease-out ${isExpanded ? 'rotate-180 text-text' : 'rotate-0'}`}
              />
            </button>
          )}

          {quickCreateTo && showLabel && !(isDrawer && hasChildren) && (
            <NavLink
              viewTransition
              to={quickCreateTo}
              onClick={handleNavClick}
              title={`New ${label}`}
              aria-label={`New ${label}`}
              className="shrink-0 flex items-center justify-center size-8 pointer-coarse:size-11 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-[color,background-color,opacity] md:pointer-fine:opacity-0 md:pointer-fine:group-hover/row:opacity-100 md:pointer-fine:group-focus-within/row:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
            >
              <Plus size={16} strokeWidth={2.5} />
            </NavLink>
          )}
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
              <div className="flex flex-col gap-1 pt-1 pb-2 pl-8">
                {isDrawer && quickCreateTo && (
                  <NavLink
                    viewTransition
                    to={quickCreateTo}
                    onClick={handleNavClick}
                    className="flex min-h-11 items-center gap-2 rounded-lg px-3 t-meta font-semibold text-primary-700 dark:text-primary-300 outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
                  >
                    <Plus size={14} strokeWidth={2.5} aria-hidden />
                    New {label}
                  </NavLink>
                )}
                {children!.map((child) => {
                  if (child.onSelect) {
                    return (
                      <button
                        key={child.to}
                        type="button"
                        onClick={() => { child.onSelect?.(); handleNavClick(); }}
                        className={`rounded-lg px-3 t-meta font-medium text-text-secondary text-left outline-none cursor-pointer transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 ${isDrawer ? 'flex min-h-11 items-center py-2.5' : 'py-1.5'}`}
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
                      className={[
                        'relative rounded-lg px-3 t-meta outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
                        isDrawer ? 'flex min-h-11 items-center py-2.5' : 'py-1.5',
                        isActiveChild
                          ? 'bg-primary-50/50 text-primary-700 font-bold dark:bg-primary-500/10 dark:text-primary-300'
                          : 'text-text-secondary font-medium hover:bg-surface-hover hover:text-text',
                      ].join(' ')}
                    >
                      {isActiveChild && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 -ml-[19px] size-1.5 rounded-full bg-primary-500 ring-4 ring-surface" />
                      )}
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
        {(hasMainItems || isDrawer) && (isDrawer || isOpen) && (
        <div className="flex items-center justify-between px-3 shrink-0">
          {hasMainItems ? (
            <p
              className={[
                't-meta font-bold text-text-light tracking-wider',
                'overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out',
                (isDrawer || isOpen) ? 'max-h-5 opacity-100' : 'max-h-0 opacity-0',
              ].join(' ')}
            >
              My work
            </p>
          ) : <span aria-hidden="true" />}
          {isDrawer && (
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onNavigate}
              className="flex items-center justify-center size-11 rounded-full text-text-muted outline-none hover:text-text hover:bg-surface-hover transition-colors focus-visible:ring-2 focus-visible:ring-primary-500/40"
              aria-label="Close menu"
            >
              <X size={18} strokeWidth={2.5} aria-hidden="true" />
            </button>
          )}
        </div>
        )}

        <nav
          ref={navRef}
          aria-label="Main"
          className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1.5 -mr-1.5 [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {navItems.map((item) => renderNavItem(item, isDrawer))}

          {NAV_GROUPS.map((group) => {
            const items = adminNavItems.filter((item) => group.paths.includes(item.to));
            if (items.length === 0) return null;
            return (
              <div key={group.title} role="group" aria-label={group.title} className="flex flex-col gap-1">
                <div
                  className={[
                    'flex flex-col gap-3 transition-[padding] duration-300 ease-in-out motion-reduce:transition-none',
                    hasMainItems ? 'pt-3' : '',
                    (isDrawer || isOpen) ? 'pb-1.5' : 'pb-0',
                  ].join(' ')}
                >
                  {hasMainItems && (
                    <div
                      className={[
                        'border-t border-border transition-all duration-300 ease-in-out',
                        (isDrawer || isOpen) ? 'mx-1' : 'mx-2',
                      ].join(' ')}
                      aria-hidden="true"
                    />
                  )}
                  <p
                    className={[
                      'flex items-center gap-1.5 t-meta font-bold text-text-light tracking-wider px-3',
                      'overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out',
                      (isDrawer || isOpen) ? 'max-h-5 opacity-100' : 'max-h-0 opacity-0',
                    ].join(' ')}
                  >
                    {group.dot && <span className="size-1.5 rounded-full bg-coral-500 shrink-0" aria-hidden="true" />}
                    {group.title}
                  </p>
                </div>
                {items.map((item) => renderNavItem(item, isDrawer))}
              </div>
            );
          })}
        </nav>

        {navOverflowsAbove && (
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-1.5 z-10 h-6 bg-gradient-to-b from-surface to-transparent pointer-events-none"
          />
        )}

        {navOverflowsBelow && (
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-1.5 h-6 bg-gradient-to-t from-surface to-transparent pointer-events-none"
          />
        )}
      </div>

      <div className="shrink-0 flex flex-col gap-1 pt-3 border-t border-border">
        <p
          className={[
            't-meta font-bold text-text-light tracking-wider px-3',
            'overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out',
            (isDrawer || isOpen) ? 'max-h-5 opacity-100' : 'max-h-0 opacity-0',
          ].join(' ')}
        >
          Settings
        </p>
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
            {isOpen ? <ChevronLeft size={13} strokeWidth={2.5} /> : <ChevronRight size={13} strokeWidth={2.5} />}
          </button>
        )}
      </div>
      )}
    </>
  );
};

export const Sidebar = memo(SidebarImpl);