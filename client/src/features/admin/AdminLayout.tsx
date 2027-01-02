import { Fragment, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { glideRail } from '../../lib/railGlide';
import { usePlaceScroll } from '../../lib/placeMemory';
import { usePreloadMenu, useWarmLink } from '../../lib/routePrefetch';
import { useSwipeToClose } from '../../lib/useSwipeToClose';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Collapse } from '../../components/collapse';
import { PageFrame } from '../../components/pageFrame';
import { MaintenanceNotice } from '../../components/offlineBanner/MaintenanceNotice';
import {
  LayoutDashboard,
  Contact,
  Settings,
  FileDown,
  Tags,
  LogOut,
  Repeat,
  CalendarOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  History,
  HeartPulse,
  Grid3x3,
  Trophy,
  Crown,
  BarChart3,
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { useAuth } from "../../context/AuthContext";
import { BottomNav } from "../../components/layout";
import { BrandLogo } from "../../components/brandLogo";
import { RouteFallback } from "../../components/skeleton";
import { Breadcrumbs } from "../../components/breadcrumbs";
import { PageHeaderTitleContext } from "../../components/pageHeader/pageHeaderContext";
import { Tooltip, TooltipTrigger, TooltipContent } from "../../components/ui/tooltip";
import { AdminHeader } from "./AdminHeader";
import { ViewAsBanner } from "../viewAs/ViewAsBanner";
import { getAdminBreadcrumbs } from "./adminBreadcrumbs";
import { NAV_CHILDREN, NAV_HEADING, NAV_RAIL_LINE, NAV_ROW_BUTTON, NAV_SCROLL, navChild, navIcon, navLink, navRow, type NavRowState } from '../../components/layout/navStyles';
import { NavHighlight } from '../../components/layout/NavHighlight';
import { NavFlyout } from '../../components/layout/NavFlyout';
import { useExpandedGroups } from '../../components/layout/useExpandedGroups';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface AdminNavChild {
  to: string;
  label: string;
  adminOnly?: boolean;
}

type AdminNavGroup = 'insights' | 'people' | 'checklists' | 'system';

const GROUP_LABEL: Record<AdminNavGroup, string> = { insights: 'Insights', people: 'People', checklists: 'Checklists', system: 'System' };

interface AdminNavItem {
  group: AdminNavGroup;
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
  end: boolean;
  ownerOnly?: boolean;
  /** Said in the top bar of a phone, where the full name takes two lines. */
  phoneLabel?: string;
  children?: AdminNavChild[];
}

const CHECKLIST_CHILDREN: AdminNavChild[] = [
  { to: '/admin/scheduled-checklists', label: 'Recurring checklists' },
  { to: '/admin/dress-types', label: 'Dress types' },
  { to: '/admin/checklist-na', label: 'N/A rules' },
  { to: '/admin/checklist-former', label: 'Former people' },
  { to: '/admin/checklist-templates', label: 'Task templates' },
  { to: '/admin/checklist-recycle', label: 'Recycle bin', adminOnly: true },
  { to: '/admin/checklist-test-data', label: 'Remove old runs' },
];

const NAV: AdminNavItem[] = [
  { group: 'insights', to: '/admin/owner', icon: Crown, label: 'Owner view', end: false },
  { group: 'insights', to: '/admin', icon: LayoutDashboard, label: 'Overview', end: true },
  { group: 'insights', to: '/admin/bi', icon: BarChart3, label: 'BI dashboard', end: false },
  { group: 'insights', to: '/admin/scores', icon: Trophy, label: 'Scores', end: false },
  { group: 'insights', to: '/team/fill', icon: Grid3x3, label: 'Checklist fill', end: false },
  { group: 'insights', to: '/leave', icon: CalendarOff, label: 'Leave & holidays', end: false, ownerOnly: true },
  { group: 'people', to: '/admin/directory', icon: Contact, label: 'People and teams', end: false },
  { group: 'checklists', to: '/admin/scheduled-checklists', icon: Repeat, label: 'Checklists', end: false, children: CHECKLIST_CHILDREN },
  { group: 'system', to: '/admin/labels', icon: Tags, label: 'Labels', end: false },
  { group: 'system', to: '/admin/reports', icon: FileDown, label: 'Reports', end: false },
  { group: 'system', to: '/admin/audit-log', icon: History, label: 'Audit log', end: false },
  { group: 'system', to: '/admin/system-health', icon: HeartPulse, label: 'System health', end: false },
  { group: 'system', to: '/admin/settings', icon: Settings, label: 'Settings', end: false },
];

const PC_HIDDEN_PATHS = ['/admin/owner', '/admin/audit-log', '/admin/system-health'];

const PAGE_GUTTER = 'mx-auto w-full max-w-(--container-width) px-3 sm:px-4 lg:px-6';

const NAV_FADE = 'scroll-pb-6 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]';

const RailTip = ({ label, children }: { label: string; children: ReactNode }) => (
  <Tooltip delayDuration={0}>
    <TooltipTrigger asChild>
      <div className="flex flex-1 min-w-0 justify-center">{children}</div>
    </TooltipTrigger>
    <TooltipContent
      side="right"
      sideOffset={12}
      hideArrow
      className="rounded-lg border border-primary-500/30 bg-primary-700 px-3 py-2 text-sm font-semibold text-white shadow-none dark:bg-primary-600"
    >
      {label}
    </TooltipContent>
  </Tooltip>
);

const SignOutButton = ({ onSignOut, showLabel }: { onSignOut: () => void; showLabel: boolean }) => {
  const button = (
    <button
      type="button"
      onClick={onSignOut}
      aria-label="Sign out"
      className={cn(navLink(showLabel, false), 'cursor-pointer text-left font-medium text-text-secondary transition-colors duration-150 ease-out hover:bg-danger/10 hover:text-danger')}
    >
      <LogOut size={20} className="shrink-0" aria-hidden="true" />
      {showLabel && 'Sign out'}
    </button>
  );
  return (
    <div className="flex shrink-0 border-t border-border pt-3">
      {showLabel ? button : <RailTip label="Sign out">{button}</RailTip>}
    </div>
  );
};

const matchesPath = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);

const activeChildTo = (children: AdminNavChild[] | undefined, pathname: string) =>
  children?.filter((child) => matchesPath(pathname, child.to)).sort((a, b) => b.to.length - a.to.length)[0]?.to;

/** Dashboard, area, page. */
const MENU_LEVEL = 3;

const RAIL_KEY = 'karya-admin-rail';

/** Desktops remember the choice for good, tablets for this visit, phones not at all: their menu always starts closed. */
const railStorage = () => {
  if (window.matchMedia('(min-width: 1024px)').matches) return localStorage;
  if (window.matchMedia('(min-width: 768px)').matches) return sessionStorage;
  return null;
};

const readRailOpen = () => {
  const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
  try {
    const saved = railStorage()?.getItem(RAIL_KEY);
    return isDesktop ? saved !== 'closed' : saved === 'open';
  } catch {
    return isDesktop;
  }
};

export const AdminLayout = () => {
  const { logout, user } = useAuth();
  const location = useLocation();
  const warmLink = useWarmLink();

  const OWNER_NAV_PATHS = ['/admin/owner', '/admin', '/admin/bi', '/admin/scores', '/team/fill', '/leave'];
  const nav = user?.role === 'ADMIN'
    ? NAV.filter((item) => !item.ownerOnly)
    : (user?.role === 'OWNER'
      ? NAV.filter((item) => OWNER_NAV_PATHS.includes(item.to))
      : NAV.filter((item) => !item.ownerOnly && !PC_HIDDEN_PATHS.includes(item.to)))
      .map((item) => (item.children ? { ...item, children: item.children.filter((child) => !child.adminOnly) } : item));

  usePreloadMenu(['/', ...nav.map((item) => item.to)]);

  const [sidebarOpen, setSidebarOpen] = useState(readRailOpen);
  useEffect(() => {
    try {
      railStorage()?.setItem(RAIL_KEY, sidebarOpen ? 'open' : 'closed');
    } catch {
      return;
    }
  }, [sidebarOpen]);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && !window.matchMedia('(min-width: 768px)').matches
  );
  const mobileDrawerOpen = isMobileViewport && sidebarOpen;
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const closeMobileDrawer = useCallback(() => setSidebarOpen(false), [setSidebarOpen]);
  const toggleSidebar = useCallback(() => glideRail(() => setSidebarOpen((v) => !v)), []);
  const drawerSwipe = useSwipeToClose(closeMobileDrawer);
  const wasMobileDrawerOpenRef = useRef(false);

  const { expandedKeys, toggleExpanded } = useExpandedGroups(
    NAV.find((item) => activeChildTo(item.children, location.pathname))?.to,
  );

  useEffect(() => {
    const mobileMq = window.matchMedia('(min-width: 768px)');
    const railMq = window.matchMedia('(min-width: 1024px)');
    const handleMobileChange = (e: MediaQueryListEvent) => {
      setIsMobileViewport(!e.matches);
      setSidebarOpen(readRailOpen());
    };
    const handleRailChange = () => setSidebarOpen(readRailOpen());
    mobileMq.addEventListener('change', handleMobileChange);
    railMq.addEventListener('change', handleRailChange);
    return () => {
      mobileMq.removeEventListener('change', handleMobileChange);
      railMq.removeEventListener('change', handleRailChange);
    };
  }, []);

  useEffect(() => {
    if (mobileDrawerOpen) {
      mobileDrawerRef.current?.focus();
      wasMobileDrawerOpenRef.current = true;
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setSidebarOpen(false);
      };
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
    if (wasMobileDrawerOpenRef.current) {
      document.getElementById('admin-sidebar-toggle')?.focus();
    }
    wasMobileDrawerOpenRef.current = false;
  }, [mobileDrawerOpen]);

  const flatNavEntries = NAV.flatMap((item) =>
    item.children?.length
      ? item.children.map((child) => ({ to: child.to, label: child.label, phoneLabel: undefined, end: false }))
      : [{ to: item.to, label: item.label, phoneLabel: item.phoneLabel, end: item.end }]
  );
  const currentNav = flatNavEntries
    .filter((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))
    .sort((a, b) => b.to.length - a.to.length)[0];

  const trail = getAdminBreadcrumbs(location.pathname, location.search);
  const pageLabel = currentNav?.label ?? trail?.at(-1)?.label ?? 'Overview';
  // The top bar and the side menu already say where a first-level page is, so the trail shows only on pages inside one.
  const breadcrumbs = trail && trail.length > MENU_LEVEL ? trail : null;

  const handleNavClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const pageRef = useRef<HTMLElement>(null);
  usePlaceScroll(pageRef);

  const navRef = useRef<HTMLElement>(null);
  const drawerNavRef = useRef<HTMLElement>(null);
  useEffect(() => {
    for (const el of [navRef.current, drawerNavRef.current]) {
      const current = Array.from(el?.querySelectorAll<HTMLElement>('[aria-current="page"]') ?? []).find((link) => !link.closest('[inert]'));
      current?.scrollIntoView({ block: 'nearest' });
    }
  }, [location.pathname, sidebarOpen, isMobileViewport]);

  const renderNavItem = ({ to, icon: Icon, label, end, children }: AdminNavItem, isDrawer: boolean) => {
    const hasChildren = !!children?.length;
    const showLabel = isDrawer || sidebarOpen;
    const isExpanded = expandedKeys.has(to);
    const activeChild = activeChildTo(children, location.pathname);
    const hasActiveChild = !!activeChild;
    const isItemActive = end ? location.pathname === to : location.pathname.startsWith(to) || (to === '/admin/scores' && location.pathname.startsWith('/admin/data-check'));
    const isActiveOrChild = isItemActive || hasActiveChild;
    const collapsedRail = !isDrawer && !sidebarOpen;
    const state: NavRowState = !isActiveOrChild ? 'idle' : hasActiveChild && showLabel && isExpanded ? 'parent' : 'current';

    const link = (
      <NavLink
        viewTransition
        to={to}
        end={end}
        aria-current={state === 'parent' ? 'false' : 'page'}
        onClick={handleNavClick}
        {...warmLink(to)}
        className={navLink(showLabel, isDrawer)}
      >
        <span className={navIcon(state)}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={showLabel ? 'line-clamp-2 min-w-0 leading-tight' : 'sr-only'}>{label}</span>
      </NavLink>
    );

    return (
      <div key={to}>
        <div data-nav-row={to} className={navRow(state)}>
          {state === 'current' && <NavHighlight />}
          {collapsedRail && !hasChildren ? (
            <RailTip label={label}>{link}</RailTip>
          ) : collapsedRail && hasChildren ? (
            <NavFlyout label={label} items={children.map((child) => ({ ...child, active: child.to === activeChild }))}>
              {link}
            </NavFlyout>
          ) : link}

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
        </div>

        {hasChildren && showLabel && (
          <Collapse open={isExpanded}>
            <div className={NAV_CHILDREN}>
              {children!.map((child) => {
                const isChildActive = child.to === activeChild;
                return (
                  <NavLink
                    viewTransition
                    key={child.to}
                    to={child.to}
                    onClick={handleNavClick}
                    {...warmLink(child.to)}
                    className={navChild(isChildActive, isDrawer)}
                  >
                    {isChildActive && isExpanded && <NavHighlight />}
                    <span className="truncate">{child.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </Collapse>
        )}
      </div>
    );
  };


  const renderNav = (isDrawer: boolean) =>
    nav.map((item, i) => {
      const starts = i === 0 || nav[i - 1].group !== item.group;
      const expanded = isDrawer || sidebarOpen;
      return (
        <Fragment key={item.to}>
          {starts && !expanded && i > 0 && <span className={NAV_RAIL_LINE} aria-hidden="true" />}
          {/* The Checklists group holds one item of the same name, so a heading would only repeat it. */}
          {starts && expanded && (item.group === 'checklists'
            ? <span className="h-2 shrink-0" aria-hidden="true" />
            : <p className={cn(NAV_HEADING, i > 0 && 'pt-4')}>{GROUP_LABEL[item.group]}</p>)}
          {renderNavItem(item, isDrawer)}
        </Fragment>
      );
    });
  return (
    <div className="flex flex-col h-(--app-height) overflow-hidden bg-background text-text transition-colors duration-300 font-sans pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <a
        href="#main-content"
        inert={mobileDrawerOpen}
        onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-border focus:bg-surface focus:px-4 t-card font-display font-semibold text-text outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        Skip to content
      </a>
      <ViewAsBanner />
      <div inert={mobileDrawerOpen}>
        <AdminHeader onToggleSidebar={toggleSidebar} pageLabel={pageLabel} phoneLabel={currentNav?.phoneLabel} />
      </div>

      <div className="flex flex-1 min-h-0 relative">
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className={cn(
            'md:hidden fixed inset-0 z-[45] bg-black/50 motion-safe:backdrop-blur-[2px] touch-manipulation transition-opacity duration-280 ease-out motion-reduce:transition-none',
            sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none',
          )}
        />

        <aside
          ref={mobileDrawerRef}
          {...drawerSwipe.handlers}
          style={drawerSwipe.dragStyle}
          tabIndex={-1}
          role="dialog"
          aria-modal={sidebarOpen}
          inert={!sidebarOpen}
          aria-label="Navigation menu"
          className={cn(
            "md:hidden fixed top-0 bottom-0 left-0 z-50 w-72 max-w-[80vw] h-full flex flex-col rounded-r-3xl bg-surface border-r border-border px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(1rem+var(--safe-bottom))] transition-[translate] duration-280 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform motion-reduce:transition-none focus:outline-none",
            sidebarOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"
          )}
        >
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-border pb-3">
            <NavLink
              to="/"
              viewTransition
              title="KaryaOS home"
              className="flex min-h-11 min-w-0 items-center rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50"
            >
              <BrandLogo className="size-9" textClassName="text-xl" />
            </NavLink>
            <button
              type="button"
              onClick={closeMobileDrawer}
              aria-label="Close menu"
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-muted outline-none transition-[color,background-color,border-color,scale] duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <nav ref={drawerNavRef} aria-label="Admin" className={cn(NAV_SCROLL, NAV_FADE)}>
            {renderNav(true)}
          </nav>

          {user && <SignOutButton onSignOut={logout} showLabel />}
        </aside>

        <div data-rail="" className="relative z-20 hidden h-full shrink-0 md:block">
          {/* The menu's surface and edge. It reaches past the left of the screen, so it can slide without a gap. */}
          <span data-rail-edge="" aria-hidden="true" className="absolute inset-y-0 right-0 w-(--sidebar-width-expanded) border-r border-border bg-surface" />
          <aside
            className={cn(
              'relative flex h-full flex-col overflow-hidden border-r border-transparent py-4',
              sidebarOpen ? 'w-(--sidebar-width-expanded) px-4' : 'w-(--sidebar-width-collapsed) px-3',
            )}
          >
            <nav ref={navRef} aria-label="Admin" className={cn(NAV_SCROLL, NAV_FADE)}>
              {renderNav(false)}
            </nav>

            {user && <SignOutButton onSignOut={logout} showLabel={sidebarOpen} />}
          </aside>

          <button
            type="button"
            data-rail-edge=""
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="absolute top-1/2 right-0 z-30 flex size-6 translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-text-muted outline-none transition-[color,background-color,border-color,scale] duration-150 ease-out hover:border-primary-300 hover:text-primary-600 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 after:absolute after:-inset-2.5 after:rounded-full after:content-['']"
          >
            {sidebarOpen ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          </button>
        </div>

        <div data-rail-page="" inert={mobileDrawerOpen} className="flex min-w-0 flex-1 flex-col bg-background">
          {breadcrumbs && (
            <div className={cn(PAGE_GUTTER, 'shrink-0 pt-3.5 pb-2 max-sm:hidden')}>
              <Breadcrumbs items={breadcrumbs} />
            </div>
          )}
          <main ref={pageRef} id="main-content" tabIndex={-1} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto outline-none">
            <div className={cn(PAGE_GUTTER, 'pb-44 md:pb-6', breadcrumbs ? 'pt-3.5 sm:pt-2' : 'pt-3.5')}>
              <PageFrame key={location.pathname} className="w-full">
                <MaintenanceNotice settingsPath="/admin/settings" />
                <Suspense fallback={<RouteFallback />}>
                  <PageHeaderTitleContext.Provider value={false}>
                    <Outlet />
                  </PageHeaderTitleContext.Provider>
                </Suspense>
              </PageFrame>
            </div>
          </main>
        </div>

      </div>

      <div inert={mobileDrawerOpen}>
        <BottomNav />
      </div>
    </div>
  );
};
