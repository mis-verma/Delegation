import { CheckCircle2, ClipboardCheck, FileClock, Layers, PauseCircle } from 'lucide-react';
import { FilterPills, type FilterPill } from '../../../../components';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { RECURRENCE_ICON, RECURRENCE_TONE } from '../../recurrenceIcons';
import { RECURRENCE_LABEL, RECURRENCE_REGISTRY } from '../../recurrenceRegistry';
import { REPEAT_KEYS, isRepeatKey, type RepeatCounts, type RepeatKey, type StatusFilter } from './listOptions';

/** The same icons and colours as `StatePill`, so a filter and the chip on a card match. */
const ITEMS: readonly FilterPill<StatusFilter>[] = [
  { key: 'all', label: 'All', help: 'Every checklist', icon: Layers, tone: 'bg-primary-700 dark:bg-primary-600' },
  { key: 'active', label: 'Active', help: 'Running on schedule', icon: CheckCircle2, tone: 'bg-success-strong' },
  { key: 'draft', label: 'Draft', help: 'Not finished, or nobody added yet', icon: FileClock, tone: 'bg-coral-500' },
  { key: 'paused', label: 'Paused', help: 'Switched off for now', icon: PauseCircle, tone: 'bg-gold-deep' },
  { key: 'audit', label: 'Audit', help: 'Every audit', icon: ClipboardCheck, tone: 'bg-solid-checklist' },
];

const REPEATS: readonly FilterPill<RepeatKey>[] = REPEAT_KEYS.map((key) => ({
  key, label: RECURRENCE_LABEL[key], help: RECURRENCE_REGISTRY[key].description, icon: RECURRENCE_ICON[key], tone: RECURRENCE_TONE[key],
}));

interface ChecklistStatusFiguresProps {
  counts: Record<StatusFilter, number>;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  active: StatusFilter;
  onChange: (status: StatusFilter) => void;
  repeats: RepeatCounts;
  repeat: ChecklistRecurrence | 'all';
  onRepeat: (repeat: ChecklistRecurrence | 'all') => void;
}

/** How many checklists are in each state, and how many repeat each way. Pressing one shows only those; pressing it again shows all. */
export const ChecklistStatusFigures = ({ counts, isLoading, isError, onRetry, active, onChange, repeats, repeat, onRepeat }: ChecklistStatusFiguresProps) => {
  const withCount = <K extends StatusFilter | RepeatKey>(pill: FilterPill<K>, count = 0): FilterPill<K> => ({
    ...pill,
    help: isError ? "Couldn't load. Press to try again." : pill.help,
    count: isLoading || isError ? null : count,
  });
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <FilterPills
        label="Checklists by status"
        pills={ITEMS.map((item) => withCount(item, counts[item.key]))}
        active={active}
        onPick={(key) => (isError ? onRetry() : onChange(key === active ? 'all' : key))}
      />
      <FilterPills
        label="Checklists by how often they repeat"
        pills={REPEATS.map((item) => withCount(item, repeats[item.key]))}
        active={isRepeatKey(repeat) ? repeat : null}
        onPick={(key) => (isError ? onRetry() : onRepeat(key === repeat ? 'all' : key))}
      />
    </div>
  );
};
