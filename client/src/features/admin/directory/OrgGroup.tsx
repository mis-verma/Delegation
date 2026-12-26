import type { ReactNode } from 'react';
import { Building2, ChevronDown, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton, badgeTone } from '../../../components';

interface OrgGroupProps {
  /** The store's id, or null for the whole company. */
  storeId: string | null;
  title: string;
  note: string;
  muted?: boolean;
  action?: ReactNode;
  /** Given when the group folds: its heading then opens and closes it. */
  fold?: { open: boolean; controls: string; onToggle: () => void };
  children: ReactNode;
}

/** A store and what sits under it: its departments on Departments, its teams on People. */
export const OrgGroup = ({ storeId, title, note, muted = false, action, fold, children }: OrgGroupProps) => {
  const Icon = storeId ? Store : Building2;
  return (
    <section aria-label={title} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface">
      <header className={cn('relative flex min-w-0 items-center gap-3 border-b px-3 py-2.5 transition-colors duration-150 ease-out sm:px-4', fold ? 'hover:bg-surface-hover/60' : null, fold && !fold.open ? 'border-transparent' : 'border-border/60')}>
        <span
          aria-hidden="true"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg text-white', muted ? 'bg-solid-muted' : badgeTone(storeId).solid)}
        >
          <Icon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="line-clamp-2 break-words t-card font-display font-bold leading-snug text-text">
            {fold ? (
              <button
                type="button"
                onClick={fold.onToggle}
                aria-expanded={fold.open}
                aria-controls={fold.controls}
                className="cursor-pointer text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500/50"
              >
                {title}
              </button>
            ) : title}
          </h3>
          <p className="t-meta text-text-muted">{note}</p>
        </div>
        {action}
        {fold && <ChevronDown className={cn('size-5 shrink-0 text-text-muted transition-transform duration-200 ease-out', fold.open && 'rotate-180')} aria-hidden="true" />}
      </header>
      {children}
    </section>
  );
};

export const OrgGroupSkeleton = ({ rows = 3, columns = 3 }: { rows?: number; columns?: 1 | 3 }) => (
  <div className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface" aria-hidden="true">
    <div className="flex items-center gap-3 border-b border-border/60 px-3 py-2.5 sm:px-4">
      <Skeleton className="size-9 rounded-lg" />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
    <div className={cn('grid gap-1 p-1.5', columns === 3 && 'sm:grid-cols-2 xl:grid-cols-3')}>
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
