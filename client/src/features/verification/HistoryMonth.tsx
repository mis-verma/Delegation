import { decidedCount } from './decisionMonths';
import { HistoryDay, type ReopenControl } from './HistoryDay';
import { HistoryMonthPanel } from './HistoryMonthPanel';
import { useDecisionMonthQuery, type ChecklistDecisionResult } from './useChecklistDecisions';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

const EMPTY_TEXT: Record<ChecklistDecisionResult | 'all', string> = {
  all: 'Nothing was approved or sent back in this month.',
  approved: 'Nothing was approved in this month.',
  sent_back: 'Nothing was sent back in this month.',
};

interface HistoryMonthProps {
  month: string;
  result?: ChecklistDecisionResult;
  today: string;
  /** The running month opens by itself, with its latest date open inside. */
  current: boolean;
  reopen: ReopenControl;
}

/** One month of approvals and send-backs. */
export const HistoryMonth = ({ month, result, today, current, reopen }: HistoryMonthProps) => {
  const [open, setOpen] = useKeptOnBack(`month-${month}`, current);
  const query = useDecisionMonthQuery(month, open);
  const days = query.data?.filter((day) => decidedCount(day, result) > 0) ?? [];
  return (
    <HistoryMonthPanel
      month={month}
      open={open}
      onToggle={() => setOpen((was) => !was)}
      query={query}
      days={days}
      total={days.reduce((sum, day) => sum + decidedCount(day, result), 0)}
      noun="decisions"
      emptyText={EMPTY_TEXT[result ?? 'all']}
    >
      {(day, i) => <HistoryDay key={day.day} counts={day} result={result} today={today} startOpen={current && i === 0} reopen={reopen} />}
    </HistoryMonthPanel>
  );
};
