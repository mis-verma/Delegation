import { Suspense, lazy, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CalendarClock, ClipboardList, ShieldCheck, TicketPlus } from 'lucide-react';
import { Fab, PageHeader, PageBackButton, type FabAction } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { ApprovalListSkeleton } from '../verification/ApprovalList';
import { TeamWorkApprovals } from './approvals/TeamWorkApprovals';

const ChecklistApprovals = lazy(() => import('../checklist/instance/ChecklistApprovals').then((m) => ({ default: m.ChecklistApprovals })));
const ApprovalCoverCard = lazy(() => import('../checklist/ApprovalCoverCard').then((m) => ({ default: m.ApprovalCoverCard })));

type ApprovalsTab = 'work' | 'checklists';

const TABS: readonly ApprovalsTab[] = ['work', 'checklists'];
const LABELS: Record<ApprovalsTab, string> = { work: 'Tickets and delegations', checklists: 'Checklists' };
const SHORT_LABELS: Partial<Record<ApprovalsTab, string>> = { work: 'Work' };
const COVER_ROLES = new Set(['ADMIN', 'PC', 'MANAGER', 'SENIOR']);

export const TeamApprovalsPage = () => {
  const [params, setParams] = useSearchParams();
  const tab: ApprovalsTab = params.get('tab') === 'checklists' ? 'checklists' : 'work';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [coverRequest, setCoverRequest] = useState(0);

  const actions: FabAction[] = [
    { key: 'ticket', label: 'New ticket', description: 'Report an issue or ask another team for help', icon: TicketPlus, onClick: () => navigate('/tickets?create=1') },
    { key: 'delegation', label: 'New delegation', description: 'Give a piece of work to someone', icon: ClipboardList, onClick: () => navigate('/tasks?create=1') },
    ...(user && COVER_ROLES.has(user.role)
      ? [{ key: 'cover', label: 'Approval cover', description: 'Going on leave? Let someone approve for you', icon: CalendarClock, onClick: () => setCoverRequest((n) => n + 1) }]
      : []),
  ];

  const change = (next: ApprovalsTab) => {
    setParams(next === 'work' ? {} : { tab: next }, { replace: true });
  };

  return (
    <div className="flex w-full flex-col gap-5">
      <PageBackButton />
      <PageHeader icon={ShieldCheck} title="Team approvals" subtitle="Decide on new requests, approve finished work and review checklists for your department." />
      <Suspense fallback={null}>
        <ApprovalCoverCard openRequest={coverRequest} />
      </Suspense>
      <PeriodTabControl value={tab} options={TABS} labels={LABELS} shortLabels={SHORT_LABELS} onChange={change} className="w-full sm:w-md" fill />
      {tab === 'work' ? (
        <TeamWorkApprovals />
      ) : (
        <Suspense fallback={<ApprovalListSkeleton />}>
          <ChecklistApprovals embedded />
        </Suspense>
      )}
      <Fab sheetTitle="Quick actions" aria-label="Quick actions" actions={actions} />
    </div>
  );
};
