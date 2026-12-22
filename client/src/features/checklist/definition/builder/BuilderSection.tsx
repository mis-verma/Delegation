import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEmbeddedBuilder } from './embeddedBuilder';

export const RoundIcon = ({ icon: Icon, tone, className }: { icon: LucideIcon; tone: string; className?: string }) => (
  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-white', tone, className)} aria-hidden="true">
    <Icon className="size-4" />
  </span>
);

interface BuilderSectionProps {
  title: string;
  hint?: ReactNode;
  icon?: LucideIcon;
  /** Solid fill of the round icon. */
  tone?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

export const BuilderSection = ({ title, hint, icon, tone = 'bg-primary-600', aside, className, children }: BuilderSectionProps) => (
  <section aria-label={title} className={cn('flex min-w-0 flex-col gap-4 rounded-2xl border border-border/60 bg-surface p-4', className)}>
    <header className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {icon && <RoundIcon icon={icon} tone={tone} />}
        <span className="flex min-w-0 flex-col">
          <h3 className="t-card font-display font-bold leading-snug text-text">{title}</h3>
          {hint && <span className="t-meta text-text-muted">{hint}</span>}
        </span>
      </span>
      {aside}
    </header>
    {children}
  </section>
);

export const BuilderField = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-1.5">
    <span className="t-label">{label}</span>
    {children}
    {hint && <span className="t-meta text-text-muted">{hint}</span>}
  </div>
);

interface BuilderColumnsProps {
  label: string;
  aside: ReactNode;
  children: ReactNode;
  /** Where the summary goes when there is no room beside the work: above it, below it, or nowhere. */
  narrow?: 'first' | 'last' | 'hidden';
}

const NARROW = { first: 'order-first @4xl/step:order-none', last: '', hidden: 'hidden @4xl/step:flex' } as const;

/** Every step: the work on the left, a live summary on the right that stays in view. */
export const BuilderColumns = ({ label, aside, children, narrow = 'last' }: BuilderColumnsProps) => {
  const embedded = useEmbeddedBuilder();
  return (
    <div className="grid grid-cols-1 items-start gap-4 @4xl/step:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      <aside aria-label={label} className={cn('flex min-w-0 flex-col gap-4 @4xl/step:sticky', embedded ? '@4xl/step:top-24' : '@4xl/step:top-4', NARROW[narrow])}>
        {aside}
      </aside>
    </div>
  );
};
