import { memo, useMemo } from 'react';
import { Clock, Flag } from 'lucide-react';
import { FilterPills, type FilterPill } from '../../components/filterPills';
import { ALL_LOOK } from './statusPills';
import type { ApprovalCounts } from './useChecklistQueue';

export type ApprovalPill = keyof ApprovalCounts;

const PILLS: readonly FilterPill<ApprovalPill>[] = [
  { ...ALL_LOOK, key: 'waiting', label: 'All', help: 'Every checklist waiting for you' },
  { icon: Flag, tone: 'bg-gold-deep', key: 'attention', label: 'Needs a look', short: 'Flagged', help: 'Failed checks, missing or weak photos' },
  { icon: Clock, tone: 'bg-alert', key: 'old', label: 'Over a day', short: '1 day+', help: 'Waiting more than 24 hours' },
];

interface ApprovalPillsProps {
  counts: ApprovalCounts | null;
  active: ApprovalPill | null;
  onPick: (pill: ApprovalPill) => void;
}

export const ApprovalPills = memo(function ApprovalPills({ counts, active, onPick }: ApprovalPillsProps) {
  const pills = useMemo(() => PILLS.map((pill) => ({ ...pill, count: counts ? counts[pill.key] : null })), [counts]);
  return <FilterPills label="Show" pills={pills} active={active} onPick={onPick} className="flex-1" />;
});
