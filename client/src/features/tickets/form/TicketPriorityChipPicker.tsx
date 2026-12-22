import { PrioritySelect } from '../../../components/priorityChip';
import { PRIORITY_CONFIG } from '../ticketDisplay';
import type { TicketPriority } from './formConstants';

const TINT: Record<TicketPriority, string> = {
  LOW: 'bg-surface-hover text-text-muted',
  MEDIUM: 'bg-priority-medium/10 text-priority-medium-ink',
  HIGH: 'bg-priority-high/10 text-priority-high-ink',
  CRITICAL: 'bg-priority-critical text-white',
};

const OPTIONS = (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((value) => {
  const { label, solid, icon } = PRIORITY_CONFIG[value];
  return { value, label, solid, icon, tint: TINT[value] };
});

export const TicketPriorityChipPicker = ({
  value,
  onChange,
  fullWidth = false,
  triggerClassName,
}: {
  value: TicketPriority;
  onChange: (v: TicketPriority) => void;
  fullWidth?: boolean;
  triggerClassName?: string;
}) => <PrioritySelect value={value} onChange={onChange} options={OPTIONS} fullWidth={fullWidth} triggerClassName={triggerClassName} />;
