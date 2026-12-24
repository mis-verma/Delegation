import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router';
import { Contact, Users, Building2, Store, Network, Radio, Tag, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { PageHeader, PageTabPanel, PageTabs, Skeleton } from '../../../components';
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

      <PageTabs label="People and teams" tabs={visibleTabs} value={tab} onChange={setTab} phoneTabs={PHONE_TABS}>
        <PageTabPanel value="users" className="flex flex-col gap-4 max-md:pb-20">
          <AccessRequestsPanel />
          <UserList />
        </PageTabPanel>
        <PageTabPanel value="departments" className="max-md:pb-20">
          <DepartmentList />
        </PageTabPanel>
        <PageTabPanel value="stores" className="max-md:pb-20">
          <StoreList />
        </PageTabPanel>
        <PageTabPanel value="online">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <PresenceOverview />
          </Suspense>
        </PageTabPanel>
        <PageTabPanel value="categories">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <CategoryList />
          </Suspense>
        </PageTabPanel>
        <PageTabPanel value="roles">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <RolesPage />
          </Suspense>
        </PageTabPanel>
        <PageTabPanel value="settings">
          <Suspense fallback={<Skeleton className="h-48 max-w-xl rounded-2xl" />}>
            <PeopleSettings />
          </Suspense>
        </PageTabPanel>
        <PageTabPanel value="structure">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <OrgStructurePage embedded />
          </Suspense>
        </PageTabPanel>
      </PageTabs>
    </div>
  );
};
