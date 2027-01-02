import { useMemo, useState, type ReactNode } from 'react';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { Button, Collapse, InlineError, Skeleton } from '../../components';
import { CARD_GRID, SECTION_SIZE } from './cardGrid';
import { dayHeading } from './checklistSections';
import { HistoryToggle } from './HistoryToggle';
import { ShowRest } from './ShowRest';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

const DaySkeleton = ({ cards }: { cards: number }) => (
  <div className={CARD_GRID} role="status" aria-label="Loading this day">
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

interface HistoryDayPanelProps<T> {
  day: string;
  today: string;
  open: boolean;
  onToggle: () => void;
  query: UseInfiniteQueryResult<InfiniteData<{ data: T[] }>, unknown>;
  total: number;
  /** What it lists, such as "decisions". */
  noun: string;
  /** The counts beside the date. */
  counts: ReactNode;
  children: (item: T) => ReactNode;
}

/** One date in a history. Its cards load the first time it is opened. */
export const HistoryDayPanel = <T,>({ day, today, open, onToggle, query, total, noun, counts, children }: HistoryDayPanelProps<T>) => {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  const [full, setFull] = useKeptOnBack(`${noun}-all-of-${day}`, false);
  const { data, isPending, isError, isPlaceholderData, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const items = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data]);
  const shown = full ? items : items.slice(0, SECTION_SIZE);
  const { label, detail } = dayHeading(day, today);
  const panelId = `history-day-${day}`;

  return (
    <section aria-label={`${label}, ${detail}`} className="border-t border-border/50">
      <HistoryToggle level="day" open={open} controls={panelId} onToggle={onToggle} label={label} detail={detail}>{counts}</HistoryToggle>
      <Collapse id={panelId} open={open}>
        {opened && (
          <div className="flex flex-col gap-2 md:px-4 md:pb-4" aria-busy={isPlaceholderData}>
            {isPending ? <DaySkeleton cards={Math.min(total, SECTION_SIZE)} /> : isError && !data ? (
              <div className="max-md:px-3 max-md:pb-3">
                <InlineError message="We couldn't load this day. Check your connection and try again." onRetry={() => void refetch()} />
              </div>
            ) : <ul className={CARD_GRID}>{shown.map(children)}</ul>}
            {!isPending && !full && <ShowRest hidden={total - shown.length} onShow={() => setFull(true)} />}
            {full && hasNextPage && (
              <Button variant="ghost" size="sm" className="self-center pointer-coarse:h-11" isLoading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                Load {total - items.length} more
              </Button>
            )}
          </div>
        )}
      </Collapse>
    </section>
  );
};
