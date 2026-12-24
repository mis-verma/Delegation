import type { ReactNode } from 'react';
import { AlertCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Switch, type BadgeTone } from '../../../components';

interface FormFieldProps {
  htmlFor?: string;
  label: ReactNode;
  hint?: ReactNode;
  warning?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}

export const FormField = ({ htmlFor, label, hint, warning, error, children, className }: FormFieldProps) => (
  <div className={cn('flex flex-col gap-1.5 w-full', className)}>
    <label htmlFor={htmlFor} className="t-label">{label}</label>
    {children}
    {error && (
      <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-danger animate-in slide-in-from-top-1 fade-in duration-200">
        <AlertCircle className="size-4 shrink-0" aria-hidden />
        {error}
      </p>
    )}
    {warning && (
      <p className="flex items-start gap-1.5 t-meta font-display text-warning">
        <AlertCircle className="size-4 shrink-0 mt-px" aria-hidden />
        <span>{warning}</span>
      </p>
    )}
    {hint && <p className="t-meta font-display text-text-muted">{hint}</p>}
  </div>
);

interface FormSectionProps {
  title: string;
  icon?: LucideIcon;
  description?: ReactNode;
  /** Solid fill for the round icon. */
  tone?: string;
  children: ReactNode;
}

export const FormSection = ({ title, icon: Icon, description, tone = 'bg-primary-600', children }: FormSectionProps) => (
  // Plain sections split by a line: the sheet is already the card, so a box inside it would nest a card in a card.
  <section className="flex flex-col gap-4 border-t border-border/60 pt-5 first:border-t-0 first:pt-0 [[data-preview]+&]:border-t-0 [[data-preview]+&]:pt-0">
    <div className="flex items-center gap-3">
      {Icon && (
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-white', tone)} aria-hidden>
          <Icon className="size-4" />
        </span>
      )}
      <div className="flex min-w-0 flex-col">
        <h3 className="t-section font-display font-bold leading-tight text-text">{title}</h3>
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
    <div data-preview aria-label="Card preview" className={cn('badge-band flex flex-col gap-3 rounded-2xl p-4', tone.band)}>
      <div className="flex items-center gap-3">
        <div className={cn('shrink-0 ring-4 ring-surface', leadShape === 'round' ? 'rounded-full' : 'rounded-xl')}>{lead}</div>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="line-clamp-2 break-words t-section font-display font-bold leading-tight text-text">{title}</p>
          {subtitle && <p className="truncate t-meta font-display text-text-secondary">{subtitle}</p>}
        </div>
      </div>
      {shown.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {shown.map(({ icon: FactIcon, label, warn }) => (
            <li
              key={label}
              className={cn('flex min-h-7 min-w-0 items-center gap-1.5 rounded-full bg-surface px-2.5 t-meta font-display font-semibold duration-200 ease-out animate-in fade-in zoom-in-95', warn ? 'text-warning' : 'text-text')}
            >
              <FactIcon className={cn('size-3.5 shrink-0', warn ? 'text-warning' : 'text-text-muted')} aria-hidden />
              <span className="min-w-0 truncate">{label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Switch rows that belong together, in one box with a line between them. */
export const ToggleList = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border">{children}</div>
);

interface ToggleFieldProps {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  icon: LucideIcon;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}

/** One setting with a switch, always inside a ToggleList. Its icon fills in when it is on. */
export const ToggleField = ({ id, label, description, icon: Icon, checked, onChange, disabled }: ToggleFieldProps) => (
  <label
    htmlFor={id}
    className="flex min-h-14 cursor-pointer items-center gap-3 bg-surface px-3 py-2.5 transition-colors duration-150 ease-out pointer-fine:hover:bg-surface-hover/50 has-disabled:cursor-not-allowed has-disabled:opacity-60"
  >
    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ease-out', checked ? 'bg-success-strong text-white' : 'bg-surface-hover text-text-muted')} aria-hidden>
      <Icon className="size-4" />
    </span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="t-card font-display font-semibold text-text">{label}</span>
      {description && <span className="t-meta font-display leading-snug text-text-muted">{description}</span>}
    </span>
    <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} className="shrink-0" />
  </label>
);
