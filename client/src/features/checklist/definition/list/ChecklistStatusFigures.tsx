import { CheckCircle2, FileClock, Layers, PauseCircle } from 'lucide-react';
import { FilterPills, type FilterPill } from '../../../../components';
import type { StatusFilter } from './listOptions';

/** The same icons and colours as `StatePill`, so a filter and the chip on a card match. */
const ITEMS: readonly FilterPill<StatusFilter>[] = [
  { key: 'all', label: 'All', help: 'Every checklist', icon: Layers, tone: 'bg-primary-700 dark:bg-primary-600' },
  { key: 'active', label: 'Active', help: 'Running on schedule', icon: CheckCircle2, tone: 'bg-success-strong' },
  { key: 'draft', label: 'Draft', help: 'Nobody added yet', icon: FileClock, tone: 'bg-coral-500' },
  { key: 'paused', label: 'Paused', help: 'Switched off for now', icon: PauseCircle, tone: 'bg-gold-deep' },
];

interface ChecklistStatusFiguresProps {
  counts: Record<StatusFilter, number>;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  active: StatusFilter;
  onChange: (status: StatusFilter) => void;
}

/** How many checklists are in each state, in one slim row. Pressing one shows only those; pressing it again shows all. */
export const ChecklistStatusFigures = ({ counts, isLoading, isError, onRetry, active, onChange }: ChecklistStatusFiguresProps) => (
  <FilterPills
    label="Checklists by status"
    pills={ITEMS.map((item) => ({
      ...item,
      help: isError ? "Couldn't load. Press to try again." : item.help,
      count: isLoading || isError ? null : counts[item.key],
    }))}
    active={active}
    onPick={(key) => (isError ? onRetry() : onChange(key === active ? 'all' : key))}
  />
);
