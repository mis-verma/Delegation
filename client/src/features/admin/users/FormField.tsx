import type { ReactNode } from 'react';
import { AlertCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Switch, type BadgeTone } from '../../../components';

const SECTION_TONE = {
  primary: 'bg-primary-500/10 text-primary-700 dark:bg-primary-500/20 dark:text-primary-300',
  coral: 'bg-coral-500/12 text-coral-700 dark:bg-coral-500/25 dark:text-coral-300',
} as const;

interface FormFieldProps {
  htmlFor?: string;
  label: ReactNode;
  icon?: LucideIcon;
  hint?: ReactNode;
  warning?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}

export const FormField = ({ htmlFor, label, icon: Icon, hint, warning, error, children, className }: FormFieldProps) => (
  <div className={cn('group/field flex flex-col gap-1.5 w-full', className)}>
    <label
      htmlFor={htmlFor}
      className="flex items-center gap-1.5 px-1 t-meta font-bold tracking-wide text-text-muted transition-colors duration-150 group-focus-within/field:text-primary-600"
    >
      {Icon && <Icon className="size-3.5 text-text-light group-focus-within/field:text-primary-500 transition-colors" strokeWidth={2.5} aria-hidden />}
      {label}
    </label>
    {children}
    {error && (
      <p role="alert" className="flex items-center gap-1.5 px-1 t-meta font-semibold text-danger">
        <AlertCircle className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
        {error}
      </p>
    )}
    {warning && (
      <p className="flex items-start gap-1.5 px-1 t-meta font-display text-warning">
        <AlertCircle className="size-3.5 shrink-0 mt-px" aria-hidden />
        <span>{warning}</span>
      </p>
    )}
    {hint && <p className="px-1 t-meta font-display text-text-muted">{hint}</p>}
  </div>
);

export const FormSection = ({ title, icon: Icon, description, tone = 'primary', children }: { title: string; icon?: LucideIcon; description?: ReactNode; tone?: keyof typeof SECTION_TONE; children: ReactNode }) => (
  <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-surface p-4 sm:p-5">
    <div className="flex items-center gap-3 border-b border-border/60 pb-3">
      {Icon && (
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', SECTION_TONE[tone])} aria-hidden>
          <Icon className="size-4" strokeWidth={2.25} />
        </span>
      )}
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="t-card font-display font-bold leading-tight text-text">{title}</h3>
        {description && <p className="t-meta font-display leading-snug text-text-muted max-sm:hidden">{description}</p>}
      </div>
    </div>
    {children}
  </section>
);

export interface PreviewFact {
  icon: LucideIcon;
  label: string;
  /** Something still missing, shown in the warning colour. */
  warn?: boolean;
}

interface FormPreviewProps {
  tone: BadgeTone;
  lead: ReactNode;
  leadShape?: 'round' | 'square';
  title: ReactNode;
  subtitle?: ReactNode;
  facts?: readonly (PreviewFact | false | null | undefined)[];
}

/** The card as it will look, updated while the form is filled in. */
export const FormPreview = ({ tone, lead, leadShape = 'round', title, subtitle, facts = [] }: FormPreviewProps) => {
  const shown = facts.filter((f): f is PreviewFact => !!f);
  return (
    <div aria-label="Card preview" className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface">
      <div className={cn('badge-band h-11', tone.band)} />
      <div className="flex items-start gap-3 px-4 pb-3.5">
        <div className={cn('-mt-6 shrink-0 ring-4 ring-surface', leadShape === 'round' ? 'rounded-full' : 'rounded-2xl')}>{lead}</div>
        <div className="flex min-w-0 flex-1 flex-col pt-1.5">
          <p className="truncate t-card font-display font-bold leading-tight text-text">{title}</p>
          {subtitle && <p className="truncate t-meta font-display text-text-muted">{subtitle}</p>}
        </div>
      </div>
      {shown.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-border/60 px-4 py-2.5">
          {shown.map(({ icon: FactIcon, label, warn }) => (
            <li key={label} className={cn('flex min-w-0 items-center gap-1.5 t-meta font-display font-semibold', warn ? 'text-warning' : 'text-text-secondary')}>
              <FactIcon className={cn('size-3.5 shrink-0', warn ? 'text-warning' : 'text-text-light')} aria-hidden />
              <span className="min-w-0 truncate">{label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** A setting with a switch on the right, the same in every People & Teams form. */
export const ToggleField = ({ id, label, description, checked, onChange, disabled }: { id: string; label: ReactNode; description?: ReactNode; checked: boolean; onChange: (next: boolean) => void; disabled?: boolean }) => (
  <label
    htmlFor={id}
    className={cn(
      'flex min-h-11 cursor-pointer items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors duration-150 ease-out has-disabled:cursor-not-allowed has-disabled:opacity-60',
      checked ? 'border-primary-500/40 bg-primary-500/5 dark:bg-primary-500/10' : 'border-border/60 bg-surface hover:border-border-hover',
    )}
  >
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="t-card font-display font-semibold text-text">{label}</span>
      {description && <span className="t-meta font-display text-text-muted">{description}</span>}
    </span>
    <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} className="shrink-0" />
  </label>
);
