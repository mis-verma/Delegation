import { Clock, Radio, UserX } from 'lucide-react';
import { IconChip } from '../iconChip';

interface PresenceChipProps {
  online?: boolean;
  text: string;
  deactivated?: boolean;
  deactivatedLabel?: string;
  className?: string;
  compact?: boolean;
}

export const PresenceChip = ({ online, text, deactivated = false, deactivatedLabel = 'Deactivated', className, compact = false }: PresenceChipProps) => {
  if (deactivated) return <IconChip icon={compact ? false : UserX} tone="bg-text-muted" label={deactivatedLabel} className={className} />;
  if (online) return <IconChip icon={compact ? false : Radio} tone="bg-success" label="Online now" className={className} labelClassName={compact ? 'text-success-strong dark:text-success' : undefined} />;
  if (!text) return null;
  return <IconChip icon={compact ? false : Clock} tone="bg-text-light" label={text} className={className} />;
};
