import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '../button';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
  /** Hide it below md, where the page's floating + already does the same thing. */
  desktopOnly?: boolean;
}

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  tone?: 'neutral' | 'success';
  action?: EmptyStateAction;
  size?: 'default' | 'compact';
  className?: string;
}

const TONE_TILE_CLASS = {
  neutral: 'bg-surface border-border text-text-muted',
  success: 'bg-success/10 border-success/25 text-success',
} as const;

const TONE_COMPACT_ICON_CLASS = {
  neutral: 'text-text-muted/60',
  success: 'text-success',
} as const;

export const EmptyState = ({ icon: Icon, title, description, tone = 'neutral', action, size = 'default', className = '' }: EmptyStateProps) => {
  if (size === 'compact') {
    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 min-h-28 px-4 py-4 text-center border border-border rounded-xl bg-surface/30 ${className}`}>
        <Icon size={16} className={TONE_COMPACT_ICON_CLASS[tone]} strokeWidth={1.75} />
        <p className="t-meta font-display font-medium text-text-muted">{title}</p>
        {description && <p className="t-meta font-display text-text-light">{description}</p>}
        {action && (
          <Button variant="outline" size="sm" onClick={action.onClick} className={`min-h-11 sm:min-h-0 rounded-md font-medium${action.desktopOnly ? ' max-md:hidden' : ''}`}>
            {action.icon && <action.icon size={14} />}
            {action.label}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center justify-center py-10 px-5 text-center bg-surface rounded-lg border border-border sm:py-16 sm:px-6 ${className}`}>
      <div className={`flex items-center justify-center mb-4 size-12 rounded-md border sm:size-14 ${TONE_TILE_CLASS[tone]}`}>
        <Icon size={24} strokeWidth={1.5} />
      </div>
      <h3 className="t-section font-display font-bold text-text">{title}</h3>
      {description && (
        <p className="text-sm font-display text-text-muted mt-2 max-w-sm leading-relaxed">{description}</p>
      )}
      {action && (
        <Button variant="outline" size="sm" onClick={action.onClick} className={`mt-5 min-h-11 rounded-md font-medium sm:min-h-0${action.desktopOnly ? ' max-md:hidden' : ''}`}>
          {action.icon && <action.icon size={14} />}
          {action.label}
        </Button>
      )}
    </div>
  );
};
