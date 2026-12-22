import { Fragment, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSwipeToClose } from '../../lib/useSwipeToClose';
import { NavLink, Outlet, useLocation } from 'react-router';
import { MaintenanceNotice } from '../../components/offlineBanner/MaintenanceNotice';
import {
  LayoutDashboard,
  Contact,
  Settings,
  FileDown,
  Tags,
  LogOut,
  Repeat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import { Popover, PopoverAnchor, PopoverContent } from "../../components/ui/popover";
import { Tooltip, TooltipTrigger, TooltipContent } from "../../components/ui/tooltip";
import { AdminHeader } from "./AdminHeader";
import { ViewAsBanner } from "../viewAs/ViewAsBanner";
import { getAdminBreadcrumbs } from "./adminBreadcrumbs";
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
  children?: AdminNavChild[];
}

const CHECKLIST_CHILDREN: AdminNavChild[] = [
  { to: '/admin/scheduled-checklists', label: 'Recurring Checklists' },
  { to: '/admin/dress-types', label: 'Dress Types' },
  { to: '/admin/checklist-na', label: 'N/A rules' },
  { to: '/admin/checklist-former', label: 'Former People' },
  { to: '/admin/checklist-templates', label: 'Task Templates' },
  { to: '/admin/checklist-recycle', label: 'Recycle bin', adminOnly: true },
  { to: '/admin/checklist-test-data', label: 'Remove old runs', adminOnly: true },
];

const NAV: AdminNavItem[] = [
  { group: 'insights', to: '/admin/owner', icon: Crown, label: 'Owner view', end: false },
  { group: 'insights', to: '/admin', icon: LayoutDashboard, label: 'Overview & Analytics', end: true },
  { group: 'insights', to: '/admin/bi', icon: BarChart3, label: 'BI Dashboard', end: false },
  { group: 'insights', to: '/admin/scores', icon: Trophy, label: 'Scores', end: false },
  { group: 'insights', to: '/team/fill', icon: Grid3x3, label: 'Checklist Fill', end: false },
  { group: 'people', to: '/admin/directory', icon: Contact, label: 'People & Teams', end: false },
  { group: 'checklists', to: '/admin/scheduled-checklists', icon: Repeat, label: 'Checklists', end: false, children: CHECKLIST_CHILDREN },
  { group: 'system', to: '/admin/labels', icon: Tags, label: 'Labels', end: false },
  { group: 'system', to: '/admin/reports', icon: FileDown, label: 'Reports', end: false },
  { group: 'system', to: '/admin/audit-log', icon: History, label: 'Audit Log', end: false },
  { group: 'system', to: '/admin/system-health', icon: HeartPulse, label: 'System Health', end: false },
  { group: 'system', to: '/admin/settings', icon: Settings, label: 'Settings', end: false },
];

const PC_HIDDEN_PATHS = ['/admin/owner', '/admin/audit-log', '/admin/system-health'];

const PAGE_GUTTER = 'mx-auto w-full max-w-(--container-width) px-3 sm:px-4 md:px-3';

const NAV_LINK_BASE =
  "group relative flex flex-1 min-w-0 items-center gap-3 px-2.5 py-1.5 min-h-11 rounded-xl text-sm font-medium transition-all duration-300 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 active:scale-[0.98]";
const NAV_LINK_ACTIVE = "bg-primary-500/10 text-primary-700 font-semibold dark:bg-primary-500/15 dark:text-primary-300";
const NAV_LINK_INACTIVE = "text-text-secondary hover:bg-surface-hover hover:text-text";
const NAV_ICON_TILE = "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-150";
const NAV_ICON_ACTIVE = "bg-primary-800 text-white";
const NAV_ICON_INACTIVE = "bg-primary-500/10 text-primary-600 dark:text-primary-300";
const CHILD_LINK_BASE =
  "relative flex items-center min-w-0 min-h-11 lg:min-h-0 rounded-lg px-3 py-2 t-meta font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500";
const CHILD_LINK_ACTIVE = "bg-primary-500/10 text-primary-700 font-semibold dark:bg-primary-500/15 dark:text-primary-300";
const CHILD_LINK_INACTIVE = "text-text-secondary hover:bg-surface-hover hover:text-text";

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
      className={cn(
        'flex min-h-11 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 text-sm font-medium text-text-secondary outline-none transition-colors duration-200 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-danger/40 active:scale-[0.985]',
        !showLabel && 'justify-center px-0',
      )}
    >
      <span className={cn(NAV_ICON_TILE, NAV_ICON_INACTIVE)}>
        <LogOut size={20} aria-hidden="true" />
      </span>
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

const RAIL_KEY = 'karya-admin-rail';

export const AdminLayout = () => {
  const { logout, user } = useAuth();
  const location = useLocation();
  const pageRef = useRef<HTMLDivElement>(null);

  const OWNER_NAV_PATHS = ['/admin/owner', '/admin', '/admin/bi', '/admin/scores', '/team/fill'];
  const nav = user?.role === 'ADMIN'
    ? NAV
    : (user?.role === 'OWNER'
      ? NAV.filter((item) => OWNER_NAV_PATHS.includes(item.to))
      : NAV.filter((item) => !PC_HIDDEN_PATHS.includes(item.to)))
      .map((item) => (item.children ? { ...item, children: item.children.filter((child) => !child.adminOnly) } : item));

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(min-width: 1024px)').matches) return false;
    try {
      return localStorage.getItem(RAIL_KEY) !== 'closed';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!window.matchMedia('(min-width: 1024px)').matches) return;
    try {
      localStorage.setItem(RAIL_KEY, sidebarOpen ? 'open' : 'closed');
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
  const drawerSwipe = useSwipeToClose(closeMobileDrawer);
  const wasMobileDrawerOpenRef = useRef(false);

  const { expandedKeys, toggleExpanded } = useExpandedGroups(
    NAV.find((item) => activeChildTo(item.children, location.pathname))?.to,
  );

  useEffect(() => {
    const mobileMq = window.matchMedia('(min-width: 768px)');
    const railMq = window.matchMedia('(min-width: 1024px)');
    const handleMobileChange = (e: MediaQueryListEvent) => setIsMobileViewport(!e.matches);
    const handleRailChange = (e: MediaQueryListEvent) => setSidebarOpen(e.matches);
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
      ? item.children.map((child) => ({ to: child.to, label: child.label, end: false }))
      : [{ to: item.to, label: item.label, end: item.end }]
  );
  const currentNav = flatNavEntries
    .filter((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))
    .sort((a, b) => b.to.length - a.to.length)[0];

  const breadcrumbs = getAdminBreadcrumbs(location.pathname, location.search);
  const pageLabel = currentNav?.label ?? breadcrumbs?.at(-1)?.label ?? 'Overview';

  const handleNavClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const [flyoutKey, setFlyoutKey] = useState<string | null>(null);
  const suppressFlyoutReopenRef = useRef(false);

  const renderNavItem = ({ to, icon: Icon, label, end, children }: AdminNavItem, isDrawer: boolean, index = 0) => {
    const hasChildren = !!children?.length;
    const showLabel = isDrawer || sidebarOpen;
    const isExpanded = expandedKeys.has(to);
    const activeChild = activeChildTo(children, location.pathname);
    const hasActiveChild = !!activeChild;
    const isItemActive = end ? location.pathname === to : location.pathname.startsWith(to) || (to === '/admin/scores' && location.pathname.startsWith('/admin/data-check'));
    const isActiveOrChild = isItemActive || hasActiveChild;
    const collapsedRail = !isDrawer && !sidebarOpen;

    const link = (
      <NavLink
        viewTransition
        to={to}
        end={end}
        onClick={(e) => {
          if (collapsedRail && hasChildren && window.matchMedia('(pointer: coarse)').matches) {
            e.preventDefault();
            setFlyoutKey(to);
            return;
          }
          handleNavClick();
          setFlyoutKey(null);
        }}
        className={cn(
          NAV_LINK_BASE,
          !isDrawer && "focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
          collapsedRail && "justify-center px-0",
          isActiveOrChild ? NAV_LINK_ACTIVE : NAV_LINK_INACTIVE
        )}
      >
        <span className={cn(NAV_ICON_TILE, isActiveOrChild ? NAV_ICON_ACTIVE : NAV_ICON_INACTIVE)}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={cn("truncate transition-opacity duration-300", !showLabel && "hidden opacity-0")}>
          {label}
        </span>

        {isActiveOrChild && !showLabel && (
          <span aria-hidden="true" className="absolute left-0 w-1 h-1/2 bg-gold" />
        )}
      </NavLink>
    );

    return (
      <div
        key={to}
        className="animate-in fade-in slide-in-from-left-1 duration-300 ease-out motion-reduce:animate-none"
        style={{ animationFillMode: 'backwards', animationDelay: `${Math.min(index, 8) * 40}ms` }}
      >
        <div className="flex items-center gap-1">
          {collapsedRail && !hasChildren ? (
            <RailTip label={label}>{link}</RailTip>
          ) : collapsedRail && hasChildren ? (
            <Popover open={flyoutKey === to} onOpenChange={(open) => setFlyoutKey(open ? to : null)}>
              <PopoverAnchor asChild>
                <div
                  className="flex-1 min-w-0"
                  data-nav-flyout-anchor={to}
                  onMouseEnter={() => setFlyoutKey(to)}
                  onMouseLeave={() => setFlyoutKey((k) => (k === to ? null : k))}
                  onFocus={() => { if (!suppressFlyoutReopenRef.current) setFlyoutKey(to); }}
                  onBlur={(e) => {
                    const next = e.relatedTarget as Node | null;
                    const movedIntoFlyout = document.querySelector(`[data-nav-flyout-content="${to}"]`)?.contains(next);
                    if (!e.currentTarget.contains(next) && !movedIntoFlyout) {
                      setFlyoutKey((k) => (k === to ? null : k));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      (document.querySelector(`[data-nav-flyout-content="${to}"] a`) as HTMLAnchorElement | null)?.focus();
                    }
                  }}
                >
                  {link}
                </div>
              </PopoverAnchor>
              <PopoverContent
                side="right"
                align="start"
                sideOffset={10}
                className="w-52 p-1.5"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onFocusOutside={(e) => {
                  if ((e.target as HTMLElement | null)?.closest('[data-nav-flyout-anchor]')) e.preventDefault();
                }}
                onPointerDownOutside={(e) => {
                  if ((e.target as HTMLElement | null)?.closest('[data-nav-flyout-anchor]')) e.preventDefault();
                }}
                onMouseEnter={() => setFlyoutKey(to)}
                onMouseLeave={() => setFlyoutKey(null)}
                data-nav-flyout-content={to}
              >
                <p className="px-2.5 py-1.5 t-meta font-display font-bold text-text-muted">{label}</p>
                {children!.map((child, childIndex) => {
                  const isChildActive = child.to === activeChild;
                  return (
                    <NavLink
                      viewTransition
                      key={child.to}
                      to={child.to}
                      onClick={() => { handleNavClick(); setFlyoutKey(null); }}
                      onKeyDown={(e) => {
                        const links = Array.from(
                          e.currentTarget.closest(`[data-nav-flyout-content="${to}"]`)?.querySelectorAll('a') ?? [],
                        );
                        const focusAnchor = () => {
                          suppressFlyoutReopenRef.current = true;
                          setFlyoutKey(null);
                          (document.querySelector(`[data-nav-flyout-anchor="${to}"] a`) as HTMLAnchorElement | null)?.focus();
                          suppressFlyoutReopenRef.current = false;
                        };
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          (links[childIndex + 1] as HTMLAnchorElement | undefined)?.focus();
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          if (childIndex === 0) focusAnchor();
                          else (links[childIndex - 1] as HTMLAnchorElement | undefined)?.focus();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          focusAnchor();
                        }
                      }}
                      className={({ isActive: _isActive }) => cn(
                        "flex items-center min-w-0 min-h-11 lg:min-h-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                        isChildActive ? "bg-surface-hover text-text" : "text-text-secondary hover:bg-surface-hover hover:text-text"
                      )}
                    >
                      {isChildActive && <span aria-hidden="true" className="absolute left-0 top-1/2 h-1/2 w-1 -translate-y-1/2 rounded-full bg-primary-600 dark:bg-primary-400" />}
                      <span className="truncate">{child.label}</span>
                    </NavLink>
                  );
                })}
              </PopoverContent>
            </Popover>
          ) : link}

          {hasChildren && showLabel && (
            <button
              type="button"
              onClick={() => toggleExpanded(to)}
              aria-label={isExpanded ? `Collapse ${label}` : `Expand ${label}`}
              aria-expanded={isExpanded}
              className="shrink-0 flex items-center justify-center size-11 lg:size-8 rounded-lg text-text-light hover:text-text hover:bg-surface-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <ChevronDown
                size={16}
                strokeWidth={2.5}
                className={cn("transition-transform duration-300 ease-out", isExpanded ? "rotate-180 text-text" : "rotate-0 text-text-light")}
              />
            </button>
          )}
        </div>

        {hasChildren && showLabel && (
          <div
            inert={!isExpanded}
            aria-hidden={!isExpanded}
            className={cn(
              'grid overflow-hidden transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none',
              isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="min-h-0">
              <div className="flex flex-col gap-1 pt-1 pb-2 pl-11">
                {children!.map((child) => {
                  const isChildActive = child.to === activeChild;
                  return (
                    <NavLink
                      viewTransition
                      key={child.to}
                      to={child.to}
                      onClick={handleNavClick}
                      className={cn(CHILD_LINK_BASE, isChildActive ? CHILD_LINK_ACTIVE : CHILD_LINK_INACTIVE)}
                    >
                      <span className="truncate">{child.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          </div>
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
          {starts && i > 0 && <span className="my-2 h-px w-full shrink-0 bg-border" aria-hidden="true" />}
          {/* The Checklists group holds one item of the same name, so a heading would only repeat it. */}
          {starts && expanded && item.group !== 'checklists' && (
            <p className="px-3 pb-1 t-meta font-bold tracking-wider text-text-light">{GROUP_LABEL[item.group]}</p>
          )}
          {renderNavItem(item, isDrawer, i)}
        </Fragment>
      );
    });
  return (
    <div className="flex flex-col h-svh overflow-hidden bg-background text-text transition-colors duration-300 font-sans pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <a
        href="#main-content"
        onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-border focus:bg-surface focus:px-4 t-card font-display font-semibold text-text outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        Skip to content
      </a>
      <ViewAsBanner />
      <div inert={mobileDrawerOpen}>
        <AdminHeader onToggleSidebar={() => setSidebarOpen(v => !v)} pageLabel={pageLabel} />
      </div>

      <div className="flex flex-1 min-h-0 relative">
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className={cn(
            'md:hidden fixed inset-0 z-30 bg-black/50 motion-safe:backdrop-blur-[2px] touch-manipulation transition-opacity duration-200 ease-out motion-reduce:transition-none',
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
            "md:hidden fixed top-0 bottom-0 left-0 z-50 w-72 max-w-[80vw] h-full flex flex-col rounded-r-3xl bg-surface border-r border-border px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] transition-[translate] duration-300 ease-in-out focus:outline-none",
            sidebarOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"
          )}
        >
          <NavLink
            to="/"
            viewTransition
            title="KaryaOS home"
            className="flex min-h-11 items-center px-2 pb-4 mb-3 border-b border-border rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50"
          >
            <BrandLogo className="size-9" textClassName="text-xl" tagline />
          </NavLink>

          <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto no-scrollbar pr-1 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]">
            {renderNav(true)}
          </nav>

          {user && <SignOutButton onSignOut={logout} showLabel />}
        </aside>

        <div className="relative z-20 hidden h-full shrink-0 p-3 md:block">
          <aside
            className={cn(
              'flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface py-5 transition-[width,padding] duration-300 ease-out motion-reduce:transition-none',
              sidebarOpen ? 'w-(--sidebar-width-expanded) px-4' : 'w-(--sidebar-width-collapsed) px-3',
            )}
          >
            <nav aria-label="Admin" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto no-scrollbar -mr-1.5 pr-1.5 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]">
              {renderNav(false)}
            </nav>

            {user && <SignOutButton onSignOut={logout} showLabel={sidebarOpen} />}
          </aside>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="absolute top-1/2 right-3 z-30 flex size-6 translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-text-muted outline-none transition-colors duration-150 ease-out hover:border-primary-300 hover:text-primary-600 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 after:absolute after:-inset-2.5 after:rounded-full after:content-['']"
          >
            {sidebarOpen ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          </button>
        </div>

        <div inert={mobileDrawerOpen} className="flex min-w-0 flex-1 flex-col bg-background">
          {breadcrumbs && (
            <div className={cn(PAGE_GUTTER, 'shrink-0 pt-3.5 pb-2 max-sm:hidden')}>
              <Breadcrumbs items={breadcrumbs} />
            </div>
          )}
          <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto outline-none">
            <div className={cn(PAGE_GUTTER, 'pb-44 md:pb-6', breadcrumbs ? 'pt-3.5 sm:pt-2' : 'pt-3.5')}>
              <div
                ref={pageRef}
                key={location.pathname}
                className="w-full animate-in fade-in slide-in-from-bottom-2 duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <MaintenanceNotice settingsPath="/admin/settings" />
                <Suspense fallback={<RouteFallback />}>
                  <PageHeaderTitleContext.Provider value={false}>
                    <Outlet />
                  </PageHeaderTitleContext.Provider>
                </Suspense>
              </div>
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
