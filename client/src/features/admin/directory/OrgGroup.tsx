import type { ReactNode } from 'react';
import { Building2, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton, badgeTone } from '../../../components';

interface OrgGroupProps {
  /** The store's id, or null for the whole company. */
  storeId: string | null;
  title: string;
  note: string;
  muted?: boolean;
  action?: ReactNode;
  children: ReactNode;
}

/** A store and what sits under it: its departments on Departments, its teams on People. */
export const OrgGroup = ({ storeId, title, note, muted = false, action, children }: OrgGroupProps) => {
  const Icon = storeId ? Store : Building2;
  return (
    <section aria-label={title} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface">
      <header className="flex min-w-0 items-center gap-3 border-b border-border/60 px-3 py-2.5 sm:px-4">
        <span
          aria-hidden="true"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg text-white', muted ? 'bg-text-muted' : badgeTone(storeId).solid)}
        >
          <Icon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="line-clamp-2 break-words t-card font-display font-bold leading-snug text-text">{title}</h3>
          <p className="t-meta text-text-muted">{note}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
};

export const OrgGroupSkeleton = ({ rows = 3 }: { rows?: number }) => (
  <div className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface" aria-hidden="true">
    <div className="flex items-center gap-3 border-b border-border/60 px-3 py-2.5 sm:px-4">
      <Skeleton className="size-9 rounded-lg" />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
    <div className="grid gap-1 p-1.5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-2.5">
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  </div>
);
