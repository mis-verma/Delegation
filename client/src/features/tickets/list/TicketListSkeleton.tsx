import { Skeleton } from '../../../components';
import { BOARD_COLUMN_CLASS, BOARD_COLUMN_IDLE, boardRowClass } from '../../../components/boardColumn';
import { TICKET_GRID_CLASS } from './ticketGrid';
import { cn } from '@/lib/utils';
import { TableSkeleton } from '../../../components/dataTable';

type SkeletonView = 'list' | 'board' | 'table' | 'timeline';

const CardSkeleton = ({ className }: { className?: string }) => (
  <div className={cn('flex flex-col gap-2 rounded-2xl border border-border/60 bg-surface p-4', className)}>
    <div className="flex items-center justify-between gap-2">
      <Skeleton className="h-5 w-28 rounded-md" />
      <Skeleton className="h-7 w-20 shrink-0 rounded-full" />
    </div>
    <Skeleton className="h-5 w-4/5 rounded-md" />
    <Skeleton className="h-3.5 w-1/2 rounded-md" />
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <Skeleton className="h-7 w-20 rounded-full" />
      <Skeleton className="h-7 w-24 rounded-lg" />
    </div>
  </div>
);

const ListSkeleton = () => (
  <div className="flex flex-col gap-3 sm:gap-4">
    <div className="flex items-center gap-2 px-0.5">
      <Skeleton className="size-6 sm:size-7 rounded-md shrink-0" />
      <Skeleton className="h-4 w-32 rounded-md" />
    </div>
    <div className={TICKET_GRID_CLASS}>
      {Array.from({ length: 9 }).map((_, i) => (
        <CardSkeleton
          key={i}
          className={i >= 2 ? 'hidden sm:flex' : undefined}
        />
      ))}
    </div>
  </div>
);

const BoardSkeleton = () => (
  <div className={cn(boardRowClass(5), 'overflow-hidden')}>
    {Array.from({ length: 5 }).map((_, i) => (
      <div key={i} className={cn(BOARD_COLUMN_CLASS, BOARD_COLUMN_IDLE, 'xl:min-w-0')}>
        <div className="flex items-center gap-2 px-2 py-2">
          <Skeleton className="size-7 rounded-lg" />
          <Skeleton className="h-4 w-24 rounded-md" />
        </div>
        <CardSkeleton />
        <CardSkeleton className={i % 2 === 0 ? undefined : 'hidden sm:flex'} />
      </div>
    ))}
  </div>
);

const TimelineSkeleton = () => (
  <div className="w-full overflow-hidden rounded-lg border border-border/60 bg-surface">
    <div className="h-10 bg-primary-800" />
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="flex items-center border-t border-border/40">
        <div className="w-44 sm:w-52 lg:w-64 xl:w-72 shrink-0 flex flex-col gap-1.5 px-3 py-3">
          <Skeleton className="h-3.5 w-4/5 rounded-md" />
          <Skeleton className="h-3 w-1/3 rounded-md" />
        </div>
        <div className="flex-1 min-w-0 px-3">
          <Skeleton className="h-5 rounded-md" style={{ width: `${30 + ((i * 17) % 50)}%` }} />
        </div>
      </div>
    ))}
  </div>
);

export const TicketListSkeleton = ({ view = 'list' }: { view?: SkeletonView }) => {
  if (view === 'table') return <TableSkeleton label="Loading tickets" />;
  return (
    <div role="status" aria-label="Loading tickets">
      {view === 'board' ? <BoardSkeleton /> : view === 'timeline' ? <TimelineSkeleton /> : <ListSkeleton />}
    </div>
  );
};
