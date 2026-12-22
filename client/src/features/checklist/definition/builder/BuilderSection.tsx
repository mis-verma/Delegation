import type { ReactNode } from 'react';

interface BuilderSectionProps {
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
}

export const BuilderSection = ({ title, hint, aside, children }: BuilderSectionProps) => (
  <section aria-label={title} className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-surface p-4 sm:p-5">
    <header className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="t-card font-display font-bold text-text">{title}</span>
        {hint && <span className="hidden t-meta text-text-muted sm:block">{hint}</span>}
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
    {hint && <span className="t-meta font-display font-medium text-primary-700 dark:text-primary-300">{hint}</span>}
  </div>
);
