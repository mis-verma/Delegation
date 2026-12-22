import { PrioritySelect } from '../../../components/priorityChip';
import { PRIORITY_CONFIG } from '../ticketDisplay';
import type { TicketPriority } from './formConstants';

const LEVEL = { LOW: 'low', MEDIUM: 'medium', HIGH: 'high', CRITICAL: 'critical' } as const satisfies Record<TicketPriority, string>;

const OPTIONS = (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((value) => {
  const { label, solid, icon } = PRIORITY_CONFIG[value];
  return { value, label, solid, icon, level: LEVEL[value] };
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
