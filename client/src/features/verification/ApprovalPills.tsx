import { memo, useMemo } from 'react';
import { FilterPills } from './FilterPills';
import type { ApprovalCounts } from './useChecklistQueue';

export type ApprovalPill = keyof ApprovalCounts;

const PILLS: readonly { key: ApprovalPill; label: string; short?: string; help: string }[] = [
  { key: 'waiting', label: 'All', help: 'Every checklist waiting for you' },
  { key: 'attention', label: 'Needs a look', short: 'Flagged', help: 'Failed checks, missing or weak photos' },
  { key: 'old', label: 'Over a day', short: '1 day+', help: 'Waiting more than 24 hours' },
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
