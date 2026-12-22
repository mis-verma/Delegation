import { Skeleton, PANEL_CLASS } from '../../../../components';
import { cn } from '@/lib/utils';
import { STEPS } from './builderModel';

export const BuilderSkeleton = ({ embedded }: { embedded: boolean }) => (
  <div className={cn('flex w-full flex-col', !embedded && 'gap-4 pt-1 sm:pt-2.5')} aria-busy="true">
    {!embedded && <Skeleton className="h-4 w-72 max-w-full rounded max-sm:hidden" />}
    <div className={cn('flex flex-col', !embedded && PANEL_CLASS)}>
      <div className="flex flex-col gap-4 border-b border-border/60 px-4 py-3 sm:px-5 sm:py-4">
        {!embedded && (
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 shrink-0 rounded-full" />
            <Skeleton className="h-6 w-56 max-w-full rounded" />
          </div>
        )}
        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
          {STEPS.map((step) => <Skeleton key={step.key} className="h-12 rounded-xl" />)}
        </div>
      </div>
      <div className="flex min-h-80 flex-col gap-4 px-3 py-4 sm:px-5 sm:py-5">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    </div>
  </div>
);
