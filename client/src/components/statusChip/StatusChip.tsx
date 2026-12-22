import type { ReactNode } from 'react';
import { Ban, Clock, PauseCircle, CheckCircle2, CircleDot, Eye } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { IconChip } from '../iconChip';
import { cn } from '../../lib/utils';

export type StatusChipStatus =
  | 'due'
  | 'overdue'
  | 'on_hold'
  | 'open'
  | 'in_progress'
  | 'in_review'
  | 'pending'
  | 'pending_approval'
  | 'completed'
  | 'closed'
  | 'declined';

interface StatusChipConfig {
  label: string;
  tone: string;
  icon: LucideIcon;
}

const STATUS_CHIP_CONFIG: Record<StatusChipStatus, StatusChipConfig> = {
  due: { label: 'Due', tone: 'bg-status-progress', icon: Clock },
  overdue: { label: 'Overdue', tone: 'bg-alert', icon: Clock },
  on_hold: { label: 'On Hold', tone: 'bg-gold-deep', icon: PauseCircle },
  open: { label: 'Open', tone: 'bg-coral-500', icon: CircleDot },
  in_progress: { label: 'In Progress', tone: 'bg-priority-medium', icon: Clock },
  in_review: { label: 'In Review', tone: 'bg-status-verify', icon: Eye },
  pending: { label: 'Pending', tone: 'bg-coral-500', icon: Clock },
  pending_approval: { label: 'Pending Approval', tone: 'bg-status-verify', icon: Eye },
  completed: { label: 'Completed', tone: 'bg-success-strong', icon: CheckCircle2 },
  closed: { label: 'Closed', tone: 'bg-success-strong', icon: CheckCircle2 },
  declined: { label: 'Declined', tone: 'bg-alert', icon: Ban },
};

export interface StatusChipProps {
  status: StatusChipStatus;
  label?: ReactNode;
  icon?: LucideIcon | false;
  title?: string;
  className?: string;
  iconOnlyOnMobile?: boolean;
  showLabelOnMobile?: boolean;
  children?: ReactNode;
}

// eslint-disable-next-line react-refresh/only-export-components
export const getStatusChipMeta = (status: StatusChipStatus) => STATUS_CHIP_CONFIG[status];

export const StatusChip = ({ status, label, icon, title, className, iconOnlyOnMobile = false, children }: StatusChipProps) => {
  const config = STATUS_CHIP_CONFIG[status];
  const Icon = icon === false ? false : icon ?? config.icon;

  return (
    <IconChip
      icon={Icon}
      tone={config.tone}
      label={label ?? config.label}
      title={title}
      className={cn('shrink-0', className)}
      disc
      iconOnlyOnMobile={iconOnlyOnMobile}
    >
      {children}
    </IconChip>
  );
};
