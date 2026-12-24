import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface SettingsCardProps {
  icon: LucideIcon;
  title: string;
  aside?: ReactNode;
  hint?: string;
  tone?: 'primary' | 'warning';
  children: ReactNode;
}

export const SettingsCard = ({ icon: Icon, title, aside, hint, tone = 'primary', children }: SettingsCardProps) => (
  <section aria-label={title} className="flex flex-col gap-4 p-4 sm:p-5 rounded-2xl border border-border/60 bg-surface">
    <div className="flex items-center gap-3">
      <span className={`flex items-center justify-center size-9 rounded-full shrink-0 text-white ${tone === 'warning' ? 'bg-alert' : 'bg-primary-600'}`}>
        <Icon className="size-4" aria-hidden />
      </span>
      <h2 className="flex-1 min-w-0 t-section font-display font-bold leading-tight text-text">{title}</h2>
      {aside}
    </div>
    {children}
    {hint && <p className="t-meta text-text-muted">{hint}</p>}
  </section>
);
