import { FileClock, type LucideIcon } from 'lucide-react';
import { StatusChip, type StatusChipStatus } from '../../../components';
import { STATE_LABEL, type DefinitionState } from './definitionState';

/** The Delegation status each state borrows its colour and icon from, so both pages show the same chip. */
const LOOK: Record<DefinitionState, { status: StatusChipStatus; icon?: LucideIcon }> = {
  live: { status: 'completed' },
  paused: { status: 'on_hold' },
  draft: { status: 'open', icon: FileClock },
};

export const DefinitionStatePill = ({ state, className }: { state: DefinitionState; className?: string }) => (
  <StatusChip {...LOOK[state]} label={STATE_LABEL[state]} className={className} />
);
