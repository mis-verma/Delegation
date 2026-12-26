import { useMemo } from 'react';
import { CheckCircle2, SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CompactCardSkeleton, COMPACT_GRID, EmptyState, InlineError } from '../../components';
import { TableSkeleton } from '../../components/dataTable';
import { boardGroups } from './approvalBoard';
import { ApprovalBoardCard } from './ApprovalBoardCard';
import { ApprovalBoardTable } from './ApprovalBoardTable';
import type { ApprovalLayout } from './approvalLayout';
import { StoreGroupCard } from './StoreGroupCard';
import { RangeFooter } from './RangeFooter';
import { useApprovalBoardQuery, useApprovalRange } from './useApprovalBoard';

const SKELETON_CARDS = 6;

interface ApprovalBoardProps {
  search: string;
  storeId?: string | null;
  layout: ApprovalLayout;
}

/** One card or row per checklist, with its stores nested inside. Opening one shows every response it got, date by date. */
export const ApprovalBoard = ({ search, storeId = null, layout }: ApprovalBoardProps) => {
  const [days, setDays] = useApprovalRange();
  const { data, isPending, isError, isPlaceholderData, refetch } = useApprovalBoardQuery(days);
  const groups = useMemo(() => boardGroups(data ?? [], search, storeId), [data, search, storeId]);
  const nested = groups.some((group) => group.stores.length > 1);
  const showStore = useMemo(() => new Set(data?.map((entry) => entry.storeId)).size > 1, [data]);

  if (isPending && layout === 'table') return <TableSkeleton label="Loading checklists" />;
  if (isPending) {
    return (
      <div className={COMPACT_GRID} role="status" aria-label="Loading checklists">
        {Array.from({ length: SKELETON_CARDS }, (_, i) => <CompactCardSkeleton key={i} footer={false} facts={0} />)}
      </div>
    );
  }
  if (isError && !data) return <InlineError message="We couldn't load the checklists. Check your connection and try again." onRetry={() => void refetch()} />;

  return (
    <div className="flex min-w-0 flex-col gap-2" aria-busy={isPlaceholderData}>
      {groups.length > 0 ? layout === 'table' ? <ApprovalBoardTable groups={groups} days={days} /> : (
        <ul className={cn(COMPACT_GRID, nested && 'items-start')}>
          {groups.map((group) => (
            <li key={group.key} className="grid min-w-0">
              {group.stores.length > 1
                ? <StoreGroupCard group={group} days={days} />
                : <ApprovalBoardCard entry={group.stores[0]} days={days} showStore={showStore} />}
            </li>
          ))}
        </ul>
      ) : data?.length ? (
        <EmptyState icon={SearchX} title="No checklists match" description="Try another name or store." />
      ) : (
        <EmptyState icon={CheckCircle2} tone="success" title="All caught up" description="No checklists have come in for approval yet." />
      )}
      <RangeFooter days={days} loading={isPlaceholderData} onChange={setDays} />
    </div>
  );
};
