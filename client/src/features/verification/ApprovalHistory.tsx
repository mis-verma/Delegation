import { useCallback, useMemo } from 'react';
import { Button, useConfirm } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { useCanReopenApproval } from '../checklist/instance/useCanReopen';
import { useReopenApprovalMutation } from '../checklist/hook';
import { useOrgToday } from '../checklist/useOrgToday';
import { monthsBack } from './decisionMonths';
import { FilterPills, type FilterPill } from '../../components/filterPills';
import type { ReopenControl } from './HistoryDay';
import { HistoryMonth } from './HistoryMonth';
import { MissedMonth } from './MissedMonth';
import { seesMissedRuns } from './missedRuns';
import { ALL_LOOK, APPROVED_LOOK, MISSED_LOOK, SENT_BACK_LOOK } from './statusPills';
import type { ChecklistDecision, ChecklistDecisionResult } from './useChecklistDecisions';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

type ResultPill = 'all' | ChecklistDecisionResult | 'missed';

const PILLS: readonly FilterPill<ResultPill>[] = [
  { ...ALL_LOOK, key: 'all', label: 'All' },
  { ...APPROVED_LOOK, key: 'approved', label: 'Approved' },
  { ...SENT_BACK_LOOK, key: 'sent_back', label: 'Sent back' },
];
/** Admin and PC also see what nobody ever sent in. */
const PILLS_WITH_MISSED: readonly FilterPill<ResultPill>[] = [
  ...PILLS,
  { ...MISSED_LOOK, key: 'missed', label: 'Missed', help: 'Checklists and audits nobody filled in time' },
];

const MONTHS_STEP = 3;
const MONTHS_AT_MOST = 24;

interface ApprovalHistoryProps {
  waitingIds?: ReadonlySet<string>;
}

/** Every approval and send-back, and for Admin and PC every one missed, stacked by month and then by date. */
export const ApprovalHistory = ({ waitingIds }: ApprovalHistoryProps) => {
  const today = useOrgToday();
  const seesMissed = seesMissedRuns(useAuth().user?.role);
  const [pill, setPill] = useKeptOnBack<ResultPill>('history-pill', 'all');
  const [monthCount, setMonthCount] = useKeptOnBack('history-months', MONTHS_STEP);
  const canReopen = useCanReopenApproval();
  const confirm = useConfirm();
  const { mutate, isPending: isReopening, variables: reopeningId } = useReopenApprovalMutation();
  const pendingId = isReopening ? (reopeningId ?? null) : null;

  const ask = useCallback(async (decision: ChecklistDecision) => {
    const ok = await confirm({
      title: 'Reopen this approval?',
      description: `"${decision.title}" goes back to the waiting list so it can be reviewed again.`,
      confirmLabel: 'Reopen',
    });
    if (ok) mutate(decision.instanceId);
  }, [confirm, mutate]);

  const reopen = useMemo<ReopenControl>(() => ({
    allowed: ({ action, isLatest, isApprovedNow, instanceId }) => canReopen && action === 'APPROVE' && isLatest && isApprovedNow && !waitingIds?.has(instanceId),
    pendingId,
    ask,
  }), [canReopen, waitingIds, pendingId, ask]);

  const months = monthsBack(today, monthCount);

  return (
    <section className="flex min-w-0 flex-col gap-3 pt-2" aria-labelledby="approval-history">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="approval-history" className="t-section font-display font-bold text-text">Approval history</h2>
        <FilterPills label="Show decisions" pills={seesMissed ? PILLS_WITH_MISSED : PILLS} active={pill} onPick={setPill} />
      </div>
      {months.map((month, i) => (pill === 'missed'
        ? <MissedMonth key={`missed-${month}`} month={month} today={today} current={i === 0} />
        : <HistoryMonth key={month} month={month} result={pill === 'all' ? undefined : pill} today={today} current={i === 0} reopen={reopen} />
      ))}
      {monthCount < MONTHS_AT_MOST && (
        <Button variant="ghost" size="sm" className="self-center pointer-coarse:h-11" onClick={() => setMonthCount((n) => n + MONTHS_STEP)}>
          Earlier months
        </Button>
      )}
    </section>
  );
};
