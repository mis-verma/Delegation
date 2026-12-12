import { StatusFigureStats, type StatusFigureItem } from "../dashboard/StatusFigureStats";
import { StatusPhoneStrip } from "../dashboard/StatusPhoneStrip";
import { alertTone, doneTone, plainTone, type StatusPhoneItem } from "../dashboard/statusPhoneItems";

export type QuickFilterKey = 'pending' | 'completed' | 'due' | 'delayed';

export interface QuickFilterCounts {
  pending: number;
  completed: number;
  due: number;
  delayed: number;
}

const ITEMS: readonly StatusFigureItem<QuickFilterKey>[] = [
  { key: 'pending', kind: 'pending', label: 'Pending', short: 'Pend', help: 'Delegations still open. Tap to show only these, tap again to show all.' },
  { key: 'completed', kind: 'completed', label: 'Completed', short: 'Done', help: 'Delegations that are finished, including ones waiting for approval. Tap to show only these, tap again to show all.' },
  { key: 'due', kind: 'due', label: 'On time', short: 'On time', help: 'Delegations still open and not past their deadline. Tap to show only these, tap again to show all.' },
  { key: 'delayed', kind: 'late', label: 'Delayed', short: 'Late', help: 'Delegations past their deadline. Tap to show only these, tap again to show all.' },
];

const PHONE_ITEMS: readonly StatusPhoneItem<QuickFilterKey>[] = [
  { key: 'pending', label: 'Pending', tone: plainTone },
  { key: 'completed', label: 'Done', tone: doneTone, labelTone: 'text-success' },
  { key: 'delayed', label: 'Delayed', tone: alertTone },
];

interface TaskQuickStatsProps {
  counts: QuickFilterCounts;
  total: number;
  active: QuickFilterKey | null;
  onToggle: (key: QuickFilterKey) => void;
  onClear?: () => void;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const TaskQuickStats = ({ counts, total, active, onToggle, isLoading, error, onRetry }: TaskQuickStatsProps) => {
  const figures = <StatusFigureStats items={ITEMS} counts={counts} total={total} active={active} onToggle={onToggle} isLoading={isLoading} error={error} onRetry={onRetry} label="Delegation figures" phoneCompact phoneNoIcon />;
  return error ? figures : (
    <>
      <StatusPhoneStrip items={PHONE_ITEMS} counts={counts} active={active} onToggle={onToggle} isLoading={isLoading} label="Delegation figures" />
      <div className="hidden sm:block">{figures}</div>
    </>
  );
};
