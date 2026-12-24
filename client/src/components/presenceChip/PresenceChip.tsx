import { Clock, Radio } from 'lucide-react';
import { IconChip } from '../iconChip';
import { StatePill } from '../stateChip';

interface PresenceChipProps {
  online?: boolean;
  text: string;
  deactivated?: boolean;
  deactivatedLabel?: string;
  className?: string;
  compact?: boolean;
}

export const PresenceChip = ({ online, text, deactivated = false, deactivatedLabel = 'Deactivated', className, compact = false }: PresenceChipProps) => {
  if (deactivated) return <StatePill tone="off" label={deactivatedLabel} className={className} />;
  if (online) return <IconChip icon={compact ? false : Radio} tone="bg-success" label="Online now" className={className} labelClassName={compact ? 'text-success-strong dark:text-success' : undefined} />;
  if (!text) return null;
  return <IconChip icon={compact ? false : Clock} tone="bg-text-light" label={text} className={className} />;
};
