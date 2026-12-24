import { cn } from '@/lib/utils';
import { InlineError, PANEL_CLASS } from '../../components';
import type { ApprovalKind, ApprovalTat } from '../../api/reports';
import { HintPopover } from '../scores/HowCalculated';
import { DashCardHeader, DashCardLink } from '../dashboard/DashCardHeader';
import { FigureStrip } from '../dashboard/FigureStrip';
import { orgDayWindow } from '../dashboard/scoreDrill';
import { useApprovalTatQuery } from '../admin/analytics/useAnalyticsQueries';
import { formatDuration, overTone } from '../admin/analytics/analyticsDisplay';
import { useCanOpen } from './useReadOnlyViewer';

const KINDS: readonly ApprovalKind[] = ['checklist', 'ticket', 'delegation'];
const KIND_NOUN: Record<ApprovalKind, [string, string]> = { checklist: ['checklist', 'checklists'], ticket: ['ticket', 'tickets'], delegation: ['delegation', 'delegations'] };

const breakdown = (data: ApprovalTat, pick: (w: ApprovalTat['waiting'][ApprovalKind]) => number, none: string) => {
  const parts = KINDS.filter((k) => pick(data.waiting[k]) > 0).map((k) => {
    const n = pick(data.waiting[k]);
    return `${n} ${KIND_NOUN[k][n === 1 ? 0 : 1]}`;
  });
  return parts.length ? parts.join(', ') : none;
};

const Hint = ({ label, text }: { label: string; text: string }) => <HintPopover label={`About ${label}`}><p>{text}</p></HintPopover>;

interface OwnerApprovalsCardProps {
  from: string;
  to: string;
}

export const OwnerApprovalsCard = ({ from, to }: OwnerApprovalsCardProps) => {
  const canOpen = useCanOpen();
  const { start, end } = orgDayWindow(from, to);
  const query = useApprovalTatQuery(start, end);
  const data = query.data;
  const loading = query.isPending;
  const over = data?.waiting.total.over24h ?? null;

  return (
    <section aria-labelledby="owner-approvals-heading" className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
      <DashCardHeader
        id="owner-approvals-heading"
        title="Waiting for approval"
        action={canOpen('/verify') ? <DashCardLink to="/verify">Open queue</DashCardLink> : undefined}
      />
      {query.isError && !data ? (
        <div className="px-4 pb-4"><InlineError message="Couldn't load the approval figures." onRetry={() => void query.refetch()} /></div>
      ) : (
        <FigureStrip
          bare
          label="Waiting for approval"
          figures={[
            {
              key: 'now',
              label: 'Waiting now',
              value: data?.waiting.total.now ?? null,
              loading,
              hint: data && <Hint label="Waiting now" text={breakdown(data, (w) => w.now, 'Nothing is waiting')} />,
            },
            {
              key: 'over',
              label: 'Over 24 hours',
              value: over,
              tone: overTone(over),
              loading,
              hint: data && <Hint label="Over 24 hours" text={breakdown(data, (w) => w.over24h, 'None past the 24 hour promise')} />,
            },
            {
              key: 'avg',
              label: 'Time to decide',
              value: data?.avgDecisionHours ?? null,
              text: data?.avgDecisionHours != null ? formatDuration(data.avgDecisionHours) : undefined,
              loading,
              hint: data && <Hint label="Time to decide" text={data.decided > 0 ? `On average, over ${data.decided} decided in this period` : 'Nothing was decided in this period'} />,
            },
          ]}
        />
      )}
    </section>
  );
};
