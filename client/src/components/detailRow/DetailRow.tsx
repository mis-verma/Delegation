import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DetailRowProps {
  label: string;
  icon: LucideIcon;
  tone: string;
  children: ReactNode;
  /** Sits at the right end of the label line, such as a "Late" badge. */
  aside?: ReactNode;
  className?: string;
}

/** One labelled property in a detail sheet: icon, small label, value under it. */
export const DetailRow = ({ label, icon: Icon, tone, children, aside, className }: DetailRowProps) => (
  <div className={cn('grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 py-2.5', className)}>
    <span className={cn('row-span-2 flex size-8 shrink-0 items-center justify-center self-center rounded-lg text-white', tone)} aria-hidden="true">
      <Icon className="size-4" strokeWidth={2.25} />
    </span>
    <dt className="flex min-w-0 items-center justify-between gap-2 t-meta font-display font-semibold text-text-muted">{label}{aside && <span className="-my-1 flex min-w-0">{aside}</span>}</dt>
    <dd className="flex min-w-0 flex-wrap items-center gap-2">{children}</dd>
  </div>
);
