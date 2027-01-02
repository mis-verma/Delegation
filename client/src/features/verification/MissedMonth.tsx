import { memo } from 'react';
import type { MissedDay as MissedDayCount } from '../../api/checklistMissed';
import { HistoryDayPanel } from './HistoryDayPanel';
import { HistoryMonthPanel } from './HistoryMonthPanel';
import { MissedCard } from './MissedCard';
import { useMissedDayQuery, useMissedMonthQuery } from './useMissedRuns';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

const MissedDay = memo(function MissedDay({ day, missed, today, startOpen }: MissedDayCount & { today: string; startOpen: boolean }) {
  const [open, setOpen] = useKeptOnBack(`missed-day-${day}`, startOpen);
  return (
    <HistoryDayPanel
      day={day}
      today={today}
      open={open}
      onToggle={() => setOpen((was) => !was)}
      query={useMissedDayQuery(day, open)}
      total={missed}
      noun="missed"
      counts={<span className="text-danger">{missed} missed</span>}
    >
      {(run) => <MissedCard key={run.id} run={run} />}
    </HistoryDayPanel>
  );
});

/** One month of checklists and audits nobody filled, under the date each was due. */
export const MissedMonth = ({ month, today, current }: { month: string; today: string; current: boolean }) => {
  const [open, setOpen] = useKeptOnBack(`missed-month-${month}`, current);
  const query = useMissedMonthQuery(month, open);
  const days = query.data ?? [];
  return (
    <HistoryMonthPanel
      month={month}
      open={open}
      onToggle={() => setOpen((was) => !was)}
      query={query}
      days={days}
      total={days.reduce((sum, { missed }) => sum + missed, 0)}
      noun="missed"
      emptyText="Nothing was missed in this month."
    >
      {(day, i) => <MissedDay key={day.day} {...day} today={today} startOpen={current && i === 0} />}
    </HistoryMonthPanel>
  );
};
