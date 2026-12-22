import { AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type { PriorityChipMeta } from './PriorityChip';

export const PRIORITY_CHIP_META = {
  low: { label: 'Low', solid: 'bg-priority-low', icon: ArrowDown },
  medium: { label: 'Medium', solid: 'bg-priority-medium', icon: Minus },
  high: { label: 'High', solid: 'bg-priority-high', icon: ArrowUp },
  critical: { label: 'Critical', solid: 'bg-priority-critical', icon: AlertTriangle },
} satisfies Record<string, PriorityChipMeta>;
