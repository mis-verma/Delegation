import { memo } from 'react';
import { DecisionCard } from './DecisionCard';
import { decidedCount } from './decisionMonths';
import { HistoryDayPanel } from './HistoryDayPanel';
import { useDecisionDayQuery, type ChecklistDecision, type ChecklistDecisionDay, type ChecklistDecisionResult } from './useChecklistDecisions';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

export interface ReopenControl {
  allowed: (decision: ChecklistDecision) => boolean;
  pendingId: string | null;
  ask: (decision: ChecklistDecision) => void;
}

interface HistoryDayProps {
  counts: ChecklistDecisionDay;
  result?: ChecklistDecisionResult;
  today: string;
  startOpen: boolean;
  reopen: ReopenControl;
}

/** One date's approvals and send-backs. */
export const HistoryDay = memo(function HistoryDay({ counts, result, today, startOpen, reopen }: HistoryDayProps) {
  const { day, approved, sentBack } = counts;
  const [open, setOpen] = useKeptOnBack(`day-${day}`, startOpen);
  return (
    <HistoryDayPanel
      day={day}
      today={today}
      open={open}
      onToggle={() => setOpen((was) => !was)}
      query={useDecisionDayQuery(day, result, open)}
      total={decidedCount(counts, result)}
      noun="decisions"
      counts={(
        <>
          {result !== 'sent_back' && approved > 0 && <span className="text-success">{approved} approved</span>}
          {result !== 'approved' && sentBack > 0 && <span className="text-danger">{sentBack} sent back</span>}
        </>
      )}
    >
      {(decision) => (
        <DecisionCard
          key={decision.id}
          decision={decision}
          canReopen={reopen.allowed(decision)}
          reopening={reopen.pendingId === decision.instanceId}
          onReopen={reopen.ask}
        />
      )}
    </HistoryDayPanel>
  );
});
