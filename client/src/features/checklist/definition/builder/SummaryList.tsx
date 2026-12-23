import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SummaryFigure {
  label: string;
  value: number;
}

export const SummaryFigures = ({ label, figures }: { label: string; figures: readonly SummaryFigure[] }) => (
  <dl aria-label={label} className={cn('grid gap-2', figures.length === 4 ? 'grid-cols-4 @max-[18rem]/step:grid-cols-2 @4xl/step:grid-cols-2' : 'grid-cols-3')}>
    {figures.map((figure) => (
      <div key={figure.label} className="flex min-w-0 flex-col gap-1 rounded-xl border border-border/60 px-1 py-2.5 text-center @lg/step:px-2">
        <dd className="order-1 t-stat font-display text-text">{figure.value}</dd>
        <dt className="order-2 truncate t-meta text-text-muted">{figure.label}</dt>
      </div>
    ))}
  </dl>
);

export const SummaryLine = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <li className="flex items-start gap-2 text-sm text-text-secondary">
    <span className="flex h-lh shrink-0 items-center text-text-muted"><Icon size={16} aria-hidden="true" /></span>
    <span className="min-w-0">{children}</span>
  </li>
);
