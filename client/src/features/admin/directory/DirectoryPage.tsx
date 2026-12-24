import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router';
import { Contact, Users, Building2, Store, Network, Radio, Tag, ShieldCheck, SlidersHorizontal, Ellipsis } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { PageHeader, Skeleton } from '../../../components';
import { Dropdown } from '../../../components/dropdown';
import { useAuth } from '../../../context/AuthContext';
import { UserList } from '../users';
import { AccessRequestsPanel } from '../accessRequests/AccessRequestsPanel';
import { DirectoryStats } from './DirectoryStats';
import { DepartmentList } from '../department';
import { StoreList } from '../store';

const PresenceOverview = lazy(() => import('../presence').then((m) => ({ default: m.PresenceOverview })));
const RolesPage = lazy(() => import('../customRoles/RolesPage').then((m) => ({ default: m.RolesPage })));
const OrgStructurePage = lazy(() => import('../orgStructure').then((m) => ({ default: m.OrgStructurePage })));
const CategoryList = lazy(() => import('../../settings/CategoryList').then((m) => ({ default: m.CategoryList })));
const PeopleSettings = lazy(() => import('./PeopleSettings').then((m) => ({ default: m.PeopleSettings })));

const TABS = [
  { value: 'users', label: 'Users', short: 'People', icon: Users },
  { value: 'departments', label: 'Departments', short: 'Depts', icon: Building2 },
  { value: 'stores', label: 'Stores', short: 'Stores', icon: Store },
  { value: 'structure', label: 'Org structure', short: 'Structure', icon: Network },
  { value: 'online', label: "Who's online", short: 'Online', icon: Radio },
  { value: 'categories', label: 'Ticket categories', short: 'Tickets', icon: Tag },
  { value: 'roles', label: 'Roles', short: 'Roles', icon: ShieldCheck },
  { value: 'settings', label: 'Settings', short: 'Settings', icon: SlidersHorizontal },
] as const;

type TabValue = (typeof TABS)[number]['value'];

/** Phones show these four as tabs; the rest sit behind "More" so the bar stays one row. */
const PHONE_TABS: readonly TabValue[] = ['users', 'departments', 'stores', 'structure'];

const PHONE_ACTIVE = 'bg-primary-500/10 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 [&_svg]:stroke-[2.4]';

const TAB_CLASS = cn(
  'flex-col gap-0.5 min-h-12 px-1 py-1.5 rounded-lg t-meta font-display font-semibold',
  'max-sm:data-[state=active]:bg-primary-500/10 max-sm:dark:data-[state=active]:bg-primary-500/15 max-sm:data-[state=active]:text-primary-700 max-sm:dark:data-[state=active]:text-primary-300 max-sm:data-[state=active]:[&_svg]:stroke-[2.4]',
  'sm:flex-row sm:gap-1.5 sm:min-h-11 sm:flex-[0_0_auto] sm:px-4 sm:rounded-none sm:border-b-2 sm:border-transparent sm:-mb-px sm:text-sm sm:data-[state=active]:border-primary-600 sm:dark:data-[state=active]:border-primary-400 sm:hover:border-border-hover sm:data-[state=active]:hover:border-primary-600',
);

/** Each tab's content glides in from the side it sits on in the bar; skipped under reduced motion. */
const TAB_PANEL = 'tab-slide';
const TAB_TRAVEL_PX = 24;

const TAB_ROLES: Partial<Record<TabValue, readonly string[]>> = {
  categories: ['ADMIN', 'PC'],
  roles: ['ADMIN'],
  settings: ['ADMIN'],
};

export const DirectoryPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const visibleTabs = TABS.filter((t) => !TAB_ROLES[t.value] || (!!user && TAB_ROLES[t.value]!.includes(user.role)));
  const tabParam = searchParams.get('tab');
  const tab: TabValue = visibleTabs.find((t) => t.value === tabParam)?.value ?? 'users';
  const setTab = (next: TabValue) => setSearchParams(new URLSearchParams({ tab: next }), { replace: true });
  const at = visibleTabs.findIndex((t) => t.value === tab);
  const [shown, setShown] = useState({ at, from: 0 });
  if (shown.at !== at) setShown({ at, from: at > shown.at ? TAB_TRAVEL_PX : -TAB_TRAVEL_PX });
  const moreTabs = visibleTabs.filter((t) => !PHONE_TABS.includes(t.value));
  const moreActive = moreTabs.find((t) => t.value === tab);

  return (
    <div className="flex flex-col gap-5 w-full">
      <PageHeader icon={Contact} title="People & Teams" />

      <DirectoryStats />

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="gap-4 overflow-x-clip" style={{ '--tab-from': `${shown.from}px` } as CSSProperties}>
        <TabsList className="grid w-full grid-cols-5 gap-1 h-auto rounded-xl p-1 [&>span[aria-hidden=true]]:hidden sm:flex sm:w-full sm:flex-wrap sm:gap-0 sm:rounded-none sm:border-b sm:border-border sm:bg-transparent sm:p-0 sm:ring-0 sm:overflow-visible">
          {visibleTabs.map(({ value, label, short, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className={cn(TAB_CLASS, !PHONE_TABS.includes(value) && 'max-sm:hidden')}>
              <Icon className="size-4 sm:size-3.5" aria-hidden />
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </TabsTrigger>
          ))}
          {moreTabs.length > 0 && (
            <div className="sm:hidden">
              <Dropdown
                title="More"
                items={moreTabs.map((t) => ({ label: t.label, icon: t.icon, onClick: () => setTab(t.value) }))}
                trigger={
                  <button
                    type="button"
                    aria-label={moreActive ? `More: ${moreActive.label}` : 'More tabs'}
                    className={cn(
                      'flex w-full flex-col items-center justify-center gap-0.5 min-h-12 px-1 py-1.5 rounded-lg t-meta font-display font-semibold text-text-muted cursor-pointer outline-none transition-colors duration-200 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/50 active:scale-[0.97]',
                      moreActive && PHONE_ACTIVE,
                    )}
                  >
                    {moreActive ? <moreActive.icon className="size-4" aria-hidden /> : <Ellipsis className="size-4" aria-hidden />}
                    <span className="max-w-full truncate">{moreActive ? moreActive.short : 'More'}</span>
                  </button>
                }
              />
            </div>
          )}
        </TabsList>

        <TabsContent value="users" className={cn(TAB_PANEL, 'flex flex-col gap-4 max-md:pb-20')}>
          <AccessRequestsPanel />
          <UserList />
        </TabsContent>
        <TabsContent value="departments" className={cn(TAB_PANEL, 'max-md:pb-20')}>
          <DepartmentList />
        </TabsContent>
        <TabsContent value="stores" className={cn(TAB_PANEL, 'max-md:pb-20')}>
          <StoreList />
        </TabsContent>
        <TabsContent value="online" className={TAB_PANEL}>
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <PresenceOverview />
          </Suspense>
        </TabsContent>
        <TabsContent value="categories" className={TAB_PANEL}>
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <CategoryList />
          </Suspense>
        </TabsContent>
        <TabsContent value="roles" className={TAB_PANEL}>
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <RolesPage />
          </Suspense>
        </TabsContent>
        <TabsContent value="settings" className={TAB_PANEL}>
          <Suspense fallback={<Skeleton className="h-48 max-w-xl rounded-2xl" />}>
            <PeopleSettings />
          </Suspense>
        </TabsContent>
        <TabsContent value="structure" className={TAB_PANEL}>
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <OrgStructurePage embedded />
          </Suspense>
        </TabsContent>
      </Tabs>

    </div>
  );
};
