import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Collapse, InlineError, PANEL_CLASS, Skeleton } from '../../components';
import { decidedCount } from './decisionMonths';
import { HistoryDay, type ReopenControl } from './HistoryDay';
import { HistoryToggle } from './HistoryToggle';
import { useDecisionMonthQuery, type ChecklistDecisionResult } from './useChecklistDecisions';

const MONTH_FMT = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });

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

/** One month in the history, with its dates stacked inside. */
export const HistoryMonth = ({ month, result, today, current, reopen }: HistoryMonthProps) => {
  const [open, setOpen] = useState(current);
  const { data, isPending, isError, refetch } = useDecisionMonthQuery(month, open);
  const days = data?.filter((day) => decidedCount(day, result) > 0) ?? [];
  const total = days.reduce((sum, day) => sum + decidedCount(day, result), 0);
  const panelId = `history-month-${month}`;

  return (
    <section className={cn(PANEL_CLASS, 'min-w-0 overflow-hidden')}>
      <HistoryToggle level="month" open={open} controls={panelId} onToggle={() => setOpen((was) => !was)} label={MONTH_FMT.format(new Date(`${month}-01T00:00:00.000Z`))}>
        {data && <span className="rounded-full bg-surface-hover px-2 text-text-secondary">{total}<span className="sr-only"> decisions</span></span>}
      </HistoryToggle>
      <Collapse id={panelId} open={open}>
        {data ? (days.length > 0 ? days.map((day, i) => (
          <HistoryDay key={day.day} counts={day} result={result} today={today} startOpen={current && i === 0} reopen={reopen} />
        )) : (
          <p className="border-t border-border/50 px-3 py-4 text-sm text-text-muted md:px-4">{EMPTY_TEXT[result ?? 'all']}</p>
        )) : isError ? (
          <div className="p-3 md:p-4">
            <InlineError message="We couldn't load this month. Check your connection and try again." onRetry={() => void refetch()} />
          </div>
        ) : isPending && open ? (
          <div role="status" aria-label="Loading this month">
            {['w-24', 'w-32', 'w-28'].map((width) => (
              <div key={width} className="flex min-h-12 items-center border-t border-border/50 px-3 md:px-4"><Skeleton className={cn('h-4', width)} /></div>
            ))}
          </div>
        ) : null}
      </Collapse>
    </section>
  );
};
