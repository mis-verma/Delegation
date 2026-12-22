import type { LucideIcon } from 'lucide-react';
import { IconChip } from '../iconChip';
import { cn } from '../../lib/utils';

export interface PriorityChipMeta {
  label: string;
  solid: string;
  icon: LucideIcon;
}

interface PriorityChipProps {
  meta: PriorityChipMeta;
  className?: string;
  iconOnlyOnMobile?: boolean;
  showLabelOnMobile?: boolean;
  /** Finished work keeps its priority with a grey icon, so only open work stands out. */
  muted?: boolean;
}

export const PriorityChip = ({ meta, className, iconOnlyOnMobile = false, muted = false }: PriorityChipProps) => (
  <IconChip disc icon={meta.icon} tone={muted ? 'bg-text-muted' : meta.solid} label={meta.label} className={cn('shrink-0', muted && 'text-text-muted', className)} iconOnlyOnMobile={iconOnlyOnMobile} />
);
