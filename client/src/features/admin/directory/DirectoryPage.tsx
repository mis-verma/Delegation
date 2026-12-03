import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router';
import { Contact, Users, Building2, Store, Network, Radio, Tag, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { PageHeader, Skeleton } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { UserList } from '../users';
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

  return (
    <div className="flex flex-col gap-5 w-full">
      <PageHeader icon={Contact} title="People & Teams" />

      <DirectoryStats />

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="gap-4">
        <TabsList className="grid w-full grid-cols-4 gap-1 h-auto rounded-xl p-1 sm:flex sm:w-full sm:flex-wrap sm:gap-0 sm:rounded-none sm:border-b sm:border-border sm:bg-transparent sm:p-0 sm:ring-0 sm:overflow-visible sm:[&>span[aria-hidden=true]]:hidden">
          {visibleTabs.map(({ value, label, short, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="flex-col gap-0.5 min-h-12 px-1 py-1.5 rounded-lg t-meta font-display font-semibold sm:flex-row sm:gap-1.5 sm:min-h-11 sm:flex-[0_0_auto] sm:px-4 sm:rounded-none sm:border-b-2 sm:border-transparent sm:-mb-px sm:text-sm sm:data-[state=active]:border-primary-600 sm:dark:data-[state=active]:border-primary-400 sm:hover:border-border-hover sm:data-[state=active]:hover:border-primary-600"
            >
              <Icon className="size-4 sm:size-3.5" aria-hidden />
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="users">
          <UserList />
        </TabsContent>
        <TabsContent value="departments">
          <DepartmentList />
        </TabsContent>
        <TabsContent value="stores">
          <StoreList />
        </TabsContent>
        <TabsContent value="online">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <PresenceOverview />
          </Suspense>
        </TabsContent>
        <TabsContent value="categories">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <CategoryList />
          </Suspense>
        </TabsContent>
        <TabsContent value="roles">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <RolesPage />
          </Suspense>
        </TabsContent>
        <TabsContent value="settings">
          <Suspense fallback={<Skeleton className="h-48 max-w-xl rounded-2xl" />}>
            <PeopleSettings />
          </Suspense>
        </TabsContent>
        <TabsContent value="structure">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <OrgStructurePage embedded />
          </Suspense>
        </TabsContent>
      </Tabs>

    </div>
  );
};
