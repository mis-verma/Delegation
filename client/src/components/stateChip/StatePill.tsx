import { CheckCircle2, CircleOff, FileClock, PauseCircle, type LucideIcon } from 'lucide-react';
import { IconChip } from '../iconChip';

export type StatePillTone = 'live' | 'paused' | 'draft' | 'off';

/** Colours match the Delegation and Ticket status chips, so on, paused and off read the same on every page. */
const LOOK: Record<StatePillTone, { icon: LucideIcon; tone: string }> = {
  live: { icon: CheckCircle2, tone: 'bg-success-strong' },
  paused: { icon: PauseCircle, tone: 'bg-gold-deep' },
  off: { icon: CircleOff, tone: 'bg-text-muted' },
  draft: { icon: FileClock, tone: 'bg-coral-500' },
};

export const StatePill = ({ tone, label, className }: { tone: StatePillTone; label: string; className?: string }) => (
  <IconChip disc {...LOOK[tone]} label={label} className={className ? `shrink-0 ${className}` : 'shrink-0'} />
);
