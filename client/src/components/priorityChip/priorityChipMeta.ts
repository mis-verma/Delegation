import { AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type { PriorityChipMeta } from './PriorityChip';

/** Critical is red running into pink, so it never reads as a second High. */
const CRITICAL_FILL = 'bg-priority-critical bg-linear-to-r from-priority-high to-priority-critical';

export const PRIORITY_CHIP_META = {
  low: { label: 'Low', solid: 'bg-priority-low', icon: ArrowDown },
  medium: { label: 'Medium', solid: 'bg-priority-medium', icon: Minus },
  high: { label: 'High', solid: 'bg-priority-high', icon: ArrowUp },
  critical: { label: 'Critical', solid: CRITICAL_FILL, icon: AlertTriangle },
} satisfies Record<string, PriorityChipMeta>;

export type PriorityLevel = keyof typeof PRIORITY_CHIP_META;

/** The chosen option in a priority picker: solid in its own colour with white text. The others stay plain until clicked. */
export const PRIORITY_SELECTED_CLASS: Record<PriorityLevel, string> = {
  low: 'border-transparent bg-priority-low text-white ring-2 ring-priority-low/30',
  medium: 'border-transparent bg-priority-medium text-white ring-2 ring-priority-medium/30',
  high: 'border-transparent bg-priority-high text-white ring-2 ring-priority-high/30',
  critical: `border-transparent ${CRITICAL_FILL} text-white ring-2 ring-priority-critical/35`,
};
