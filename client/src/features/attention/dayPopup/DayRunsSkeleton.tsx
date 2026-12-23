import { Skeleton } from '../../../components';

/** Shaped like a day with one checklist. */
export const DayRunsSkeleton = () => (
  <div className="flex flex-col gap-3" role="status" aria-label="Loading the answers">
    <Skeleton className="h-5 w-2/3" />
    <Skeleton className="h-7 w-28 rounded-lg" />
    <Skeleton className="h-2 w-full rounded-full" />
    <Skeleton className="h-4 w-1/2" />
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="flex items-center gap-2.5">
        <Skeleton className="size-5 shrink-0 rounded-full" />
        <Skeleton className="h-4 flex-1" />
      </div>
    ))}
  </div>
);
