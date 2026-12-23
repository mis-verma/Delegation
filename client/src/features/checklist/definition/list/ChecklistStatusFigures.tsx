import { CheckCircle2, FileClock, ListChecks, PauseCircle } from 'lucide-react';
import { StatusFigureStats, type StatusFigureItem } from '../../../dashboard/StatusFigureStats';
import { StatusPhoneStrip } from '../../../dashboard/StatusPhoneStrip';
import { doneTone, plainTone, type StatusPhoneItem } from '../../../dashboard/statusPhoneItems';
import type { StatusFilter } from './listOptions';

// The same icon and colour each state has on its pill.
const CARDS: readonly StatusFigureItem<StatusFilter>[] = [
  { key: 'all', kind: 'total', label: 'All checklists', note: 'Every one you can see', help: 'Show every checklist', tone: { icon: ListChecks, tile: 'bg-primary-600', selected: 'border-primary-500/45 bg-primary-500/[0.06]' } },
  { key: 'active', kind: 'completed', label: 'Active', note: 'Running on schedule', help: 'Show only active checklists', tone: { icon: CheckCircle2, tile: 'bg-success-strong', selected: 'border-success/50 bg-success/[0.07]' } },
  { key: 'draft', kind: 'pending', label: 'Draft', note: 'Nobody added yet', help: 'Show only drafts', tone: { icon: FileClock, tile: 'bg-vivid-blue', selected: 'border-vivid-blue/50 bg-vivid-blue/[0.07]' } },
  { key: 'paused', kind: 'pending', label: 'Paused', note: 'Switched off for now', help: 'Show only paused checklists', tone: { icon: PauseCircle, tile: 'bg-text-muted', selected: 'border-text-muted/50 bg-text-muted/[0.08]' } },
];

const STRIP: readonly StatusPhoneItem<StatusFilter>[] = [
  { key: 'all', label: 'All', tone: plainTone },
  { key: 'active', label: 'Active', tone: doneTone },
  { key: 'draft', label: 'Draft', tone: plainTone },
  { key: 'paused', label: 'Paused', tone: plainTone },
];

interface ChecklistStatusFiguresProps {
  counts: Record<StatusFilter, number>;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  active: StatusFilter;
  onChange: (status: StatusFilter) => void;
}

/** How many checklists are in each state. Pressing one shows only those; pressing it again shows all. */
export const ChecklistStatusFigures = ({ counts, isLoading, isError, onRetry, active, onChange }: ChecklistStatusFiguresProps) => {
  const toggle = (key: StatusFilter) => onChange(key === active ? 'all' : key);
  const label = 'Checklists by status';
  return (
    <div>
      <StatusPhoneStrip label={label} items={STRIP} counts={counts} isLoading={isLoading || isError} active={active} onToggle={toggle} />
      <div className="hidden sm:block">
        <StatusFigureStats label={label} items={CARDS} counts={counts} isLoading={isLoading} error={isError} onRetry={onRetry} active={active} onToggle={toggle} />
      </div>
    </div>
  );
};
