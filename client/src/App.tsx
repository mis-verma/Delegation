import { Suspense, lazy, useEffect } from 'react';
import { createBrowserRouter, RouterProvider, Navigate, Outlet, useLocation } from 'react-router';
import { FolderKanban } from 'lucide-react';
import { ComingSoon } from './components/comingSoon';
import { useAuth } from './context/AuthContext';
import { ADMIN_AREA_ROLES, OWNER_HOME, homeFor, ownerMayVisit, type Role } from './api/auth';
import { Dashboard } from './features/dashboard';
import { PublicLayout } from './components/layout';
import { useTicketSocket } from './features/tickets/useTicketSocket';
import { useUndoShortcuts } from './lib/useUndoShortcuts';
import { useResumeUploads } from './lib/useResumeUploads';
import { useCameraRecovery } from './lib/useCameraRecovery';
import { leaveFromPopups, limitPageTransitions, trackPageSlides } from './lib/pageSlide';
import { trackPlaces } from './lib/placeMemory';
import { useKeyboardFlag } from './lib/useKeyboardFlag';
import { appPushPlatform, startAppPush } from './lib/nativePush';
import { syncWebPush } from './lib/push';
import { useTaskSocket } from './features/tasks/useTaskSocket';
import { useChecklistSocket } from './features/checklist/useChecklistSocket';
import { useNotificationSocket } from './features/notifications/useNotificationSocket';
import { MyErrorBoundary, NotFoundPage, MaintenancePage } from './components/error';
import { RouteFallback } from './components/skeleton';
import {
  AdminLayout,
  ForcePasswordChange,
  LoginForm,
  NotificationsPage,
  ForgotPasswordForm,
  RequestAccessForm,
  GetAppPage,
  ResetPasswordForm,
  HomePage,
  TicketList,
  TaskList,
  DraftDelegationsPage,
  ArchivedDelegationsPage,
  WorkListPage,
  TodoPage,
  EventList,
  CalendarPage,
  ScoresPage,
  FillHub,
  DataCheckPage,
  OwnerPage,
  OrgOverview,
  TimeOffPage,
  TeamApprovalsPage,
  VerificationQueue,
  AdminTaskList,
  SettingsLayout,
  AccountSettings,
  AppearanceSettings,
  NotificationSettings,
  LabelsPage,
  DirectoryPage,
  ReportsPage,
  ChecklistSubmissionsPage,
  DayReportPage,
  SubmissionReportPage,
  SubmissionsPrintPage,
  TatLegReportPage,
  TestDataCleanupPage,
  AdminRecycleView,
  FormerPeoplePage,
  SystemHealthPage,
  BiDashboardPage,
  AuditLogPage,
  DressTypesPage,
  ChecklistNaPage,
  SettingsPage,
  ChecklistTemplateList,
  MyChecklists,
  ChecklistInstanceDetail,
  ChecklistTemplatesGrid,
  ChecklistDefinitionDetail,
  ChecklistBuilder,
  TeamChecklists,
  ChecklistResponses,
  ChecklistApprovals,
  AuditHistory,
  AuditDates,
  ChecklistHistory,
  ChecklistWeeklyReport,
} from './pages';

import { useWritingHelpEnabled } from './features/writingHelp/writingSetting';
import { MAINTENANCE_ALL, usePublicSettingsQuery } from './lib/maintenance';

const WritingHelp = lazy(() => import('./features/writingHelp').then((m) => ({ default: m.WritingHelp })));

const ProtectedRoute = () => {
  const { token, user } = useAuth();
  const { pathname } = useLocation();
  const { data: maintenance } = usePublicSettingsQuery();
  const [writingHelp] = useWritingHelpEnabled();
  if (!token) return <Navigate to="/login" replace />;
  if (user?.mustChangePassword) return <Suspense fallback={null}><ForcePasswordChange /></Suspense>;
  if (user?.role === 'OWNER' && !ownerMayVisit(pathname)) return <Navigate to={OWNER_HOME} replace />;
  if (maintenance?.maintenanceMode && !(user && ADMIN_AREA_ROLES.includes(user.role))) {
    return <MaintenancePage message={maintenance.maintenanceMessage ?? undefined} />;
  }
  return (
    <>
      <Outlet />
      {writingHelp && <Suspense fallback={null}><WritingHelp /></Suspense>}
    </>
  );
};

const AuthRoute = () => {
  const { token, user } = useAuth();
  if (!token) return <Outlet />;
  return <Navigate to={user ? homeFor(user.role) : '/'} replace />;
};

const HomeRoute = () => {
  const { user } = useAuth();
  return user?.role === 'OWNER' ? <Navigate to={OWNER_HOME} replace /> : <HomePage />;
};

const createRoleGuard = (...roles: Role[]) => () => {
  const { token, user } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  return user && roles.includes(user.role) ? <Outlet /> : <Navigate to="/" replace />;
};

const AdminRoute = createRoleGuard(...ADMIN_AREA_ROLES, 'OWNER');
const PCRoute = createRoleGuard(...ADMIN_AREA_ROLES);

const AdminOnlyRoute = createRoleGuard('ADMIN');
const AdminOrOwnerRoute = createRoleGuard('ADMIN', 'OWNER');

const PcDeskRoute = createRoleGuard('ADMIN', 'PC');
const BiDeskRoute = createRoleGuard('ADMIN', 'PC', 'OWNER');
const VerifyQueueRoute = createRoleGuard('ADMIN', 'PC', 'APPROVAL_MANAGER');
const TicketApprovalsRoute = createRoleGuard('MANAGER', 'SENIOR');
const TatReportRoute = createRoleGuard('ADMIN', 'PC', 'MANAGER', 'SENIOR');

const ChecklistApprovalsRoute = () => {
  const { user } = useAuth();
  if (user && (user.role === 'MANAGER' || user.role === 'SENIOR')) return <Navigate to="/tickets/approvals?tab=checklists" replace />;
  return <ChecklistApprovals />;
};

const AdminOverviewRoute = () => {
  const { user } = useAuth();
  return user && [...ADMIN_AREA_ROLES, 'OWNER'].includes(user.role) ? <OrgOverview /> : <Navigate to="/admin/directory" replace />;
};

const OwnerRoute = () => {
  const { user } = useAuth();
  return user && [...ADMIN_AREA_ROLES, 'OWNER'].includes(user.role) ? <OwnerPage /> : <Navigate to="/admin/directory" replace />;
};

const AnalyticsRoute = createRoleGuard('MANAGER', 'SENIOR');

const ScoresLayout = () => {
  const { token, user } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  if (!user) return null;
  if (ADMIN_AREA_ROLES.includes(user.role) || user.role === 'OWNER') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <AdminLayout />
      </Suspense>
    );
  }
  if (user.role === 'MANAGER' || user.role === 'SENIOR') return <Dashboard />;
  return <Navigate to="/" replace />;
};

const RedirectToScores = ({ set }: { set: Record<string, string> }) => {
  const { search } = useLocation();
  const next = new URLSearchParams(search);
  next.delete('by');
  for (const [key, value] of Object.entries(set)) next.set(key, value);
  return <Navigate to={`/admin/scores?${next.toString()}`} replace />;
};

const WeeklyRedirect = () => {
  const { search } = useLocation();
  const next = new URLSearchParams(search);
  next.set('by', 'checklist');
  return <Navigate to={`/team/fill?${next.toString()}`} replace />;
};

const ScorecardRedirect = () => {
  const { search } = useLocation();
  const old = new URLSearchParams(search);
  const next = new URLSearchParams();
  const kind = old.get('view');
  const open = old.get('open');
  const from = old.get('from');
  const to = old.get('to');
  if (from) next.set('from', from);
  if (to) next.set('to', to);
  if (open && (kind === 'person' || kind === 'department' || kind === 'store')) {
    next.set('trail', JSON.stringify([{ id: open, kind, name: '' }]));
    next.set('view', kind === 'person' ? 'checklist' : kind === 'department' ? 'person' : 'department');
  } else if (kind === 'person' || kind === 'department' || kind === 'store') {
    next.set('view', kind);
  }
  return <Navigate to={`/admin/scores?${next.toString()}`} replace />;
};

const TeamRedirect = () => {
  const { search } = useLocation();
  const old = new URLSearchParams(search);
  const departmentId = old.get('departmentId');
  const personId = old.get('personId');
  const next = new URLSearchParams();
  const trail: { id: string; kind: 'department' | 'person'; name: string }[] = [];
  if (departmentId) trail.push({ id: departmentId, kind: 'department', name: '' });
  if (personId) trail.push({ id: personId, kind: 'person', name: '' });
  if (trail.length) next.set('trail', JSON.stringify(trail));
  next.set('view', personId ? 'checklist' : departmentId ? 'person' : 'department');
  return <Navigate to={`/admin/scores?${next.toString()}`} replace />;
};

const HistoryRoute = createRoleGuard('ADMIN', 'PC', 'MANAGER', 'SENIOR');
const TeamChecklistsRoute = createRoleGuard('ADMIN', 'PC', 'MANAGER', 'SENIOR', 'APPROVAL_MANAGER');

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <MyErrorBoundary />,
    children: [
      {
        element: (
          <Suspense fallback={<RouteFallback />}>
            <AuthRoute />
          </Suspense>
        ),
        children: [
          { path: '/login', element: <LoginForm /> },
          { path: '/forgot-password', element: <ForgotPasswordForm /> },
          { path: '/request-access', element: <RequestAccessForm /> },
          { path: '/reset-password', element: <ResetPasswordForm /> },
        ],
      },
      { path: '/get-app', element: <Suspense fallback={<RouteFallback />}><GetAppPage /></Suspense> },
    ],
  },
  {
    element: <ProtectedRoute />,
    errorElement: <MyErrorBoundary />,
    children: [
      // Open to everyone who signs in: the server sends only the responses the person may open.
      { path: '/checklists/day-report/:definitionId', element: <Suspense fallback={<RouteFallback />}><DayReportPage /></Suspense> },
      {
        // A document page with no app chrome, so it prints cleanly on A4.
        element: <PcDeskRoute />,
        children: [
          { path: '/admin/reports/checklists/print', element: <Suspense fallback={<RouteFallback />}><SubmissionsPrintPage /></Suspense> },
          { path: '/admin/reports/checklists/:instanceId', element: <Suspense fallback={<RouteFallback />}><SubmissionReportPage /></Suspense> },
        ],
      },
      {
        element: <Dashboard />,
        children: [
          { path: '/', element: <HomeRoute /> },
          {
            path: '/projects',
            element: (
              <ComingSoon
                icon={FolderKanban}
                title="Projects"
                description="A dedicated space to plan, track, and collaborate on multi-step work, beyond single delegations and tickets."
                features={['Milestones & timelines', 'Cross-team task grouping', 'Progress dashboards']}
              />
            ),
          },
          { path: '/calendar', element: <CalendarPage /> },
          {
            path: '/settings',
            element: <SettingsLayout/>,
            children : [
              { index : true, element : <Navigate to="/settings/account" replace />},
              { path : "account", element : <AccountSettings/>},
              { path : "appearance", element : <AppearanceSettings/>},
              { path : "alerts", element : <NotificationSettings/>},
              { path : "categories", element : <Navigate to="/admin/directory?tab=categories" replace /> },

          ] },
          { path: '/tickets', element: <TicketList /> },
          { path: '/tasks', element: <TaskList /> },
          {
            path: '/tasks/smart',
            element: (
              <TaskList
                lockCategory="delegation"
                title="Smart delegations"
                emptyTitle="No smart delegations yet"
                emptyDescription="Delegations created through the AI (Smart add on the web, or the WhatsApp bot) will show up here."
              />
            ),
          },
          { path: '/tasks/draft', element: <DraftDelegationsPage /> },
          { path: '/tasks/archived', element: <ArchivedDelegationsPage /> },
          { path: '/todo', element: <TodoPage /> },
          { path: '/work', element: <WorkListPage /> },
          { path: '/events', element: <EventList /> },
          { path: '/checklists', element: <MyChecklists /> },
          { path: '/checklists/:instanceId', element: <ChecklistInstanceDetail /> },
          {
            element: <PcDeskRoute />,
            children: [
              { path: '/checklists/audit-history', element: <AuditHistory /> },
              { path: '/checklists/audit-history/:definitionId', element: <AuditDates /> },
            ],
          },
          { path: '/dashboard', element: <Navigate to="/" replace /> },
          { path: '/checklists/approvals', element: <ChecklistApprovalsRoute /> },
          { path: '/checklists/approvals/:definitionId', element: <ChecklistResponses /> },
          {
            element: <TeamChecklistsRoute />,
            children: [{ path: '/checklists/team', element: <TeamChecklists /> }],
          },
          {
            element: <HistoryRoute />,
            children: [
              { path: '/checklists/history', element: <ChecklistHistory /> },
              { path: '/checklists/weekly', element: <ChecklistWeeklyReport /> },
            ],
          },
          {
            element: <AnalyticsRoute />,
            children: [
              { path: '/analytics', element: <OrgOverview /> },
              { path: '/team/bi', element: <BiDashboardPage /> },
            ],
          },
          {
            element: <PCRoute />,
            children: [
              { path: '/tasks/team', element: <AdminTaskList /> },
            ],
          },
          {
            element: <AdminOnlyRoute />,
            children: [
              { path: '/team', element: <TeamRedirect /> },
            ],
          },
          {
            element: <PcDeskRoute />,
            children: [
              { path: '/pc', element: <Navigate to="/?tab=approvals" replace /> },
            ],
          },
          {
            element: <VerifyQueueRoute />,
            children: [
              { path: '/verify', element: <VerificationQueue /> },
            ],
          },
          {
            element: <TicketApprovalsRoute />,
            children: [
              { path: '/tickets/approvals', element: <TeamApprovalsPage /> },
            ],
          },
          {
            element: <TatReportRoute />,
            children: [
              { path: '/tickets/turnaround', element: <TatLegReportPage /> },
            ],
          },
          { path: '/leave', element: <TimeOffPage /> },
          { path: '/notifications', element: <NotificationsPage /> },
        ],
      },
      {
        path: '/admin/scores',
        element: <ScoresLayout />,
        children: [{ index: true, element: <ScoresPage /> }],
      },
      {
        path: '/team/fill',
        element: <ScoresLayout />,
        children: [
          { index: true, element: <FillHub /> },
          { path: 'checklists', element: <WeeklyRedirect /> },
          { path: 'compliance', element: <FillHub tab="compliance" /> },
        ],
      },
      {
        element: <AdminRoute />,
        children: [
          {
            element: (
              <Suspense fallback={<RouteFallback />}>
                <AdminLayout />
              </Suspense>
            ),
            children: [
              { path: '/admin', element: <AdminOverviewRoute /> },
              { element: <AdminOrOwnerRoute />, children: [{ path: '/admin/owner', element: <OwnerRoute /> }] },
              { path: '/admin/rankings', element: <RedirectToScores set={{ view: 'department' }} /> },
              { path: '/admin/scorecard', element: <ScorecardRedirect /> },
              { path: '/admin/checklist-store-daily', element: <RedirectToScores set={{ view: 'store' }} /> },
              { element: <AdminOnlyRoute />, children: [{ path: '/admin/data-check', element: <DataCheckPage /> }] },
              { path: '/admin/analytics', element: <Navigate to="/admin" replace /> },    
              { path: '/admin/reports/tasks', element: <Navigate to="/tasks/team" replace /> },
              { path: '/admin/directory', element: <DirectoryPage /> },
              { path: '/admin/users', element: <Navigate to="/admin/directory" replace /> },
              { path: '/admin/departments', element: <Navigate to="/admin/directory" replace /> },
              { path: '/admin/stores', element: <Navigate to="/admin/directory" replace /> },
              { path: '/admin/org-structure', element: <Navigate to="/admin/directory?tab=structure" replace /> },
              { path: '/admin/checklist-templates', element: <ChecklistTemplateList /> },
              { path: '/admin/scheduled-checklists', element: <ChecklistTemplatesGrid /> },
              { path: '/admin/checklist-compliance', element: <Navigate to="/team/fill/compliance" replace /> },
              { path: '/admin/scheduled-checklists/builder', element: <ChecklistBuilder /> },
              { path: '/admin/scheduled-checklists/builder/:definitionId', element: <ChecklistBuilder /> },
              { path: '/admin/scheduled-checklists/:definitionId', element: <ChecklistDefinitionDetail /> },
              { path: '/admin/tickets', element: <TicketList /> },
              { path: '/admin/reports', element: <ReportsPage /> },
              {
                element: <PcDeskRoute />,
                children: [
                  { path: '/admin/reports/checklists', element: <ChecklistSubmissionsPage /> },
                  { path: '/admin/checklist-test-data', element: <TestDataCleanupPage /> },
                ],
              },
              { element: <BiDeskRoute />, children: [{ path: '/admin/bi', element: <BiDashboardPage /> }] },
              {
                element: <AdminOnlyRoute />,
                children: [
                  { path: '/admin/audit-log', element: <AuditLogPage /> },
                  { path: '/admin/system-health', element: <SystemHealthPage /> },
                  { path: '/admin/checklist-recycle', element: <AdminRecycleView /> },
                ],
              },
              { path: '/admin/holidays', element: <Navigate to="/leave?tab=holidays" replace /> },
              { path: '/admin/dress-types', element: <DressTypesPage /> },
              { path: '/admin/checklist-na', element: <ChecklistNaPage /> },
              { path: '/admin/checklist-former', element: <FormerPeoplePage /> },
              { path: '/admin/checklist-weekly', element: <WeeklyRedirect /> },
              { path: '/admin/presence', element: <Navigate to="/admin/directory?tab=online" replace /> },
              { path: '/admin/settings', element: <SettingsPage /> },
              { path: '/admin/labels', element: <LabelsPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

leaveFromPopups(router);
limitPageTransitions(router);
trackPageSlides(router);
trackPlaces(router);

export default function App() {
  const { user: signedInUser, isPreviewing } = useAuth();
  const pushUserId = isPreviewing ? undefined : signedInUser?.id;
  useEffect(() => (pushUserId ? startAppPush((url) => void router.navigate(url)) : undefined), [pushUserId]);
  useEffect(() => {
    if (pushUserId && !appPushPlatform()) void syncWebPush().catch(() => undefined);
  }, [pushUserId]);
  useUndoShortcuts(signedInUser?.id);
  useKeyboardFlag();
  useTicketSocket();
  useResumeUploads();
  useCameraRecovery();
  useTaskSocket();
  useChecklistSocket();
  useNotificationSocket();

  if (MAINTENANCE_ALL) return <MaintenancePage />;

  return <RouterProvider router={router} />;
}
  