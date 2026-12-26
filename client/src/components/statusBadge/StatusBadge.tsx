import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../iconChip';

export type StatusVariant = 'success' | 'warning' | 'critical' | 'neutral';

const TONE: Record<StatusVariant, string> = {
  success: 'bg-success-strong',
  warning: 'bg-gold-deep',
  critical: 'bg-alert',
  neutral: 'bg-solid-muted',
};

interface StatusBadgeProps {
  variant: StatusVariant;
  icon?: LucideIcon | false;
  label: string | number;
  title?: string;
  className?: string;
}

/** `IconChip` with a meaning instead of a colour. A neutral badge without an icon is only its words or count. */
export const StatusBadge = ({ variant, icon, label, title, className }: StatusBadgeProps) => (
  <IconChip icon={icon} tone={icon || variant !== 'neutral' ? TONE[variant] : undefined} label={label} title={title} className={cn('shrink-0', className)} />
);
