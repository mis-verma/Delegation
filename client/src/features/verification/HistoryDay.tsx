import { memo, useMemo, useState } from 'react';
import { Button, Collapse, InlineError, Skeleton } from '../../components';
import { CARD_GRID, SECTION_SIZE } from './cardGrid';
import { dayHeading } from './checklistSections';
import { DecisionCard } from './DecisionCard';
import { decidedCount } from './decisionMonths';
import { HistoryToggle } from './HistoryToggle';
import { ShowRest } from './ShowRest';
import { useDecisionDayQuery, type ChecklistDecision, type ChecklistDecisionDay, type ChecklistDecisionResult } from './useChecklistDecisions';

export interface ReopenControl {
  allowed: (decision: ChecklistDecision) => boolean;
  pendingId: string | null;
  ask: (decision: ChecklistDecision) => void;
}

const DaySkeleton = ({ cards }: { cards: number }) => (
  <div className={CARD_GRID} role="status" aria-label="Loading decisions">
    {Array.from({ length: cards }, (_, i) => (
      <div key={i} className="flex gap-3 border-t border-border/50 p-3 md:rounded-2xl md:border">
        <Skeleton className="size-9 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
    ))}
  </div>
);

interface HistoryDayProps {
  counts: ChecklistDecisionDay;
  result?: ChecklistDecisionResult;
  today: string;
  startOpen: boolean;
  reopen: ReopenControl;
}

/** One date in the history. Its decisions load the first time it is opened. */
export const HistoryDay = memo(function HistoryDay({ counts, result, today, startOpen, reopen }: HistoryDayProps) {
  const { day, approved, sentBack } = counts;
  const [open, setOpen] = useState(startOpen);
  const [opened, setOpened] = useState(startOpen);
  const [full, setFull] = useState(false);
  const { data, isPending, isError, isPlaceholderData, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useDecisionDayQuery(day, result, open);
  const decisions = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data]);
  const shown = full ? decisions : decisions.slice(0, SECTION_SIZE);
  const total = decidedCount(counts, result);
  const { label, detail } = dayHeading(day, today);
  const panelId = `history-day-${day}`;

  const toggle = () => {
    setOpened(true);
    setOpen((was) => !was);
  };

  return (
    <section aria-label={`${label}, ${detail}`} className="border-t border-border/50">
      <HistoryToggle level="day" open={open} controls={panelId} onToggle={toggle} label={label} detail={detail}>
        {result !== 'sent_back' && approved > 0 && <span className="text-success">{approved} approved</span>}
        {result !== 'approved' && sentBack > 0 && <span className="text-danger">{sentBack} sent back</span>}
      </HistoryToggle>
      <Collapse id={panelId} open={open}>
        {opened && (
          <div className="flex flex-col gap-2 md:px-4 md:pb-4" aria-busy={isPlaceholderData}>
            {isPending ? <DaySkeleton cards={Math.min(total, SECTION_SIZE)} /> : isError && !data ? (
              <div className="max-md:px-3 max-md:pb-3">
                <InlineError message="We couldn't load this day. Check your connection and try again." onRetry={() => void refetch()} />
              </div>
            ) : (
              <ul className={CARD_GRID}>
                {shown.map((decision) => (
                  <DecisionCard
                    key={decision.id}
                    decision={decision}
                    canReopen={reopen.allowed(decision)}
                    reopening={reopen.pendingId === decision.instanceId}
                    onReopen={reopen.ask}
                  />
                ))}
              </ul>
            )}
            {!isPending && !full && <ShowRest hidden={total - shown.length} onShow={() => setFull(true)} />}
            {full && hasNextPage && (
              <Button variant="ghost" size="sm" className="self-center pointer-coarse:h-11" isLoading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                Load {total - decisions.length} more
              </Button>
            )}
          </div>
        )}
      </Collapse>
    </section>
  );
});
