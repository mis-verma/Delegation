import { lazy, Suspense, useEffect } from 'react';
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
import { trackPageSlides } from './lib/pageSlide';
import { useKeyboardFlag } from './lib/useKeyboardFlag';
import { appPushPlatform, startAppPush } from './lib/nativePush';
import { syncWebPush } from './lib/push';
import { useTaskSocket } from './features/tasks/useTaskSocket';
import { useChecklistSocket } from './features/checklist/useChecklistSocket';
import { useNotificationSocket } from './features/notifications/useNotificationSocket';
import { MyErrorBoundary, NotFoundPage, MaintenancePage } from './components/error';
import { RouteFallback } from './components/skeleton';

import { MAINTENANCE_ALL, usePublicSettingsQuery } from './lib/maintenance';

const AdminLayout = lazy(() => import('./features/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));
const ForcePasswordChange = lazy(() => import('./features/auth/ForcePasswordChange').then(m => ({ default: m.ForcePasswordChange })));
const LoginForm = lazy(() => import('./features/auth/LoginForm').then(m => ({ default: m.LoginForm })));
const NotificationsPage = lazy(() => import('./features/notifications/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const ForgotPasswordForm = lazy(() => import('./features/auth/ForgotPasswordForm').then(m => ({ default: m.ForgotPasswordForm })));
const RequestAccessForm = lazy(() => import('./features/auth/RequestAccessForm').then(m => ({ default: m.RequestAccessForm })));
const GetAppPage = lazy(() => import('./features/getApp').then(m => ({ default: m.GetAppPage })));
const ResetPasswordForm = lazy(() => import('./features/auth/ResetPasswordForm').then(m => ({ default: m.ResetPasswordForm })));
const HomePage = lazy(() => import('./features/dashboard/HomePage').then(m => ({ default: m.HomePage })));
const TicketList = lazy(() => import('./features/tickets/TicketList').then(m => ({ default: m.TicketList})));
const TaskList = lazy(() => import('./features/tasks/TaskList').then(m => ({ default: m.TaskList })));
const DraftDelegationsPage = lazy(() => import('./features/tasks/DraftAndArchivedTasks').then(m => ({ default: m.DraftDelegationsPage })));
const ArchivedDelegationsPage = lazy(() => import('./features/tasks/DraftAndArchivedTasks').then(m => ({ default: m.ArchivedDelegationsPage })));
const WorkListPage = lazy(() => import('./features/dashboard/work').then(m => ({ default: m.WorkListPage })));
const TodoPage = lazy(() => import('./features/todo/TodoPage').then(m => ({ default: m.TodoPage })));
const EventList = lazy(() => import('./features/events/EventList').then(m => ({ default: m.EventList })));
const CalendarPage = lazy(() => import('./features/calendar/CalendarPage').then(m => ({ default: m.CalendarPage })));
const ScoresPage = lazy(() => import('./features/scores').then(m => ({ default: m.ScoresPage })));
const FillHub = lazy(() => import('./features/attention/FillHub').then(m => ({ default: m.FillHub })));
const DataCheckPage = lazy(() => import('./features/admin/dataCheck').then(m => ({ default: m.DataCheckPage })));
const OwnerPage = lazy(() => import('./features/owner').then(m => ({ default: m.OwnerPage })));
const OrgOverview = lazy(() => import('./features/admin/analytics').then(m => ({ default: m.OrgOverview })));
const TimeOffPage = lazy(() => import('./features/leave/TimeOffPage').then(m => ({ default: m.TimeOffPage })));
const TeamApprovalsPage = lazy(() => import('./features/tickets/TeamApprovalsPage').then(m => ({ default: m.TeamApprovalsPage })));
const VerificationQueue = lazy(() => import('./features/verification').then(m => ({ default: m.VerificationQueue })));
const AdminTaskList = lazy(() => import('./features/admin/AdminTaskList').then(m => ({ default: m.AdminTaskList })));
const SettingsLayout = lazy(() => import('./features/settings/SettingsLayout').then(m => ({ default: m.SettingsLayout })));
const AccountSettings = lazy(() => import('./features/settings/AccountSettings').then(m => ({ default: m.AccountSettings })));
const AppearanceSettings = lazy(() => import('./features/settings/AppearanceSettings').then(m => ({ default: m.AppearanceSettings })));
const NotificationSettings = lazy(() => import('./features/settings/NotificationSettings').then(m => ({ default: m.NotificationSettings })));
const LabelsPage = lazy(() => import('./features/admin/labels').then(m => ({ default: m.LabelsPage })));
const DirectoryPage = lazy(() => import('./features/admin/directory').then(m => ({ default: m.DirectoryPage })));
const ReportsPage = lazy(() => import('./features/reports').then(m => ({ default: m.ReportsPage })));
const ChecklistSubmissionsPage = lazy(() => import('./features/reports/submissions/ChecklistSubmissionsPage').then(m => ({ default: m.ChecklistSubmissionsPage })));
const SubmissionReportPage = lazy(() => import('./features/reports/submissions/SubmissionReportPage').then(m => ({ default: m.SubmissionReportPage })));
const SubmissionsPrintPage = lazy(() => import('./features/reports/submissions/SubmissionsPrintPage').then(m => ({ default: m.SubmissionsPrintPage })));
const TatLegReportPage = lazy(() => import('./features/tickets/reports/TatLegReportPage').then(m => ({ default: m.TatLegReportPage })));
const TestDataCleanupPage = lazy(() => import('./features/checklist/testData').then(m => ({ default: m.TestDataCleanupPage })));
const AdminRecycleView = lazy(() => import('./features/checklist/instance/AdminRecycleView').then(m => ({ default: m.AdminRecycleView })));
const FormerPeoplePage = lazy(() => import('./features/checklist/former').then(m => ({ default: m.FormerPeoplePage })));
const SystemHealthPage = lazy(() => import('./features/admin/health').then(m => ({ default: m.SystemHealthPage })));
const BiDashboardPage = lazy(() => import('./features/admin/biDashboard').then(m => ({ default: m.BiDashboardPage })));
const AuditLogPage = lazy(() => import('./features/admin/auditLog').then(m => ({ default: m.AuditLogPage })));
const DressTypesPage = lazy(() => import('./features/admin/dressTypes').then(m => ({ default: m.DressTypesPage })));
const ChecklistNaPage = lazy(() => import('./features/admin/checklistNa').then(m => ({ default: m.ChecklistNaPage })));
const SettingsPage = lazy(() => import('./features/admin/SettingsPage').then(m => ({ default: m.SettingsPage })));
const ChecklistTemplateList = lazy(() => import('./features/admin/checklistTemplate').then(m => ({ default: m.ChecklistTemplateList })));
const MyChecklists = lazy(() => import('./features/checklist/instance/MyChecklists').then(m => ({ default: m.MyChecklists })));
const ChecklistInstanceDetail = lazy(() => import('./features/checklist/instance/ChecklistInstanceDetail').then(m => ({ default: m.ChecklistInstanceDetail })));
const ChecklistTemplatesGrid = lazy(() => import('./features/checklist/definition/ChecklistTemplatesGrid').then(m => ({ default: m.ChecklistTemplatesGrid })));
const ChecklistDefinitionDetail = lazy(() => import('./features/checklist/definition/ChecklistDefinitionDetail').then(m => ({ default: m.ChecklistDefinitionDetail })));
const ChecklistBuilder = lazy(() => import('./features/checklist/definition/builder/ChecklistBuilder').then(m => ({ default: m.ChecklistBuilder })));
const TeamChecklists = lazy(() => import('./features/checklist/instance/TeamChecklists').then(m => ({ default: m.TeamChecklists })));
const ChecklistResponses = lazy(() => import('./features/verification/ChecklistResponses').then(m => ({ default: m.ChecklistResponses })));
const ChecklistApprovals = lazy(() => import('./features/checklist/instance/ChecklistApprovals').then(m => ({ default: m.ChecklistApprovals })));
const ChecklistHistory = lazy(() => import('./features/checklist/instance/ChecklistHistory').then(m => ({ default: m.ChecklistHistory })));
const ChecklistWeeklyReport = lazy(() => import('./features/checklist/instance/ChecklistWeeklyReport').then(m => ({ default: m.ChecklistWeeklyReport })));

const ProtectedRoute = () => {
  const { token, user } = useAuth();
  const { pathname } = useLocation();
  const { data: maintenance } = usePublicSettingsQuery();
  if (!token) return <Navigate to="/login" replace />;
  if (user?.mustChangePassword) return <Suspense fallback={null}><ForcePasswordChange /></Suspense>;
  if (user?.role === 'OWNER' && !ownerMayVisit(pathname)) return <Navigate to={OWNER_HOME} replace />;
  if (maintenance?.maintenanceMode && !(user && ADMIN_AREA_ROLES.includes(user.role))) {
    return <MaintenancePage message={maintenance.maintenanceMessage ?? undefined} />;
  }
  return (
    <>
      <Outlet />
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
                emptyDescription="Delegations created through the AI (Smart Add on the web, or the WhatsApp bot) will show up here."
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
              { element: <PcDeskRoute />, children: [{ path: '/admin/reports/checklists', element: <ChecklistSubmissionsPage /> }] },
              { element: <BiDeskRoute />, children: [{ path: '/admin/bi', element: <BiDashboardPage /> }] },
              {
                element: <AdminOnlyRoute />,
                children: [
                  { path: '/admin/audit-log', element: <AuditLogPage /> },
                  { path: '/admin/system-health', element: <SystemHealthPage /> },
                  { path: '/admin/checklist-test-data', element: <TestDataCleanupPage /> },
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

trackPageSlides(router);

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
  