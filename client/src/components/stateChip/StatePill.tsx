import { CheckCircle2, CircleOff, FileClock, PauseCircle, type LucideIcon } from 'lucide-react';
import { IconChip } from '../iconChip';

export type StatePillTone = 'live' | 'paused' | 'draft' | 'off';

/** Colours match the Delegation and Ticket status chips, so on, paused and off read the same on every page. */
const LOOK: Record<StatePillTone, { icon: LucideIcon; tone: string }> = {
  live: { icon: CheckCircle2, tone: 'bg-success-strong' },
  paused: { icon: PauseCircle, tone: 'bg-gold-deep' },
  off: { icon: CircleOff, tone: 'bg-solid-muted' },
  draft: { icon: FileClock, tone: 'bg-coral-500' },
};

interface StatePillProps {
  tone: StatePillTone;
  label: string;
  /** Only the round icon, for a small card. Its word shows on hover and is still read out. */
  iconOnly?: boolean;
  className?: string;
}

export const StatePill = ({ tone, label, iconOnly = false, className }: StatePillProps) => (
  <IconChip {...LOOK[tone]} label={label} title={iconOnly ? label : undefined} labelClassName={iconOnly ? 'sr-only' : undefined} className={className ? `shrink-0 ${className}` : 'shrink-0'} />
);
