import { memo } from 'react';
import { Link } from 'react-router';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CompactCard, COMPACT_CARD_TITLE } from '../../components';
import type { ApprovalBoardEntry } from '../../api/checklistInstances';
import { responsesPath, type RangeDays } from './approvalBoard';

const PENDING_CHIP = 'inline-flex h-6 shrink-0 items-center rounded-full bg-gold/20 px-2.5 t-meta font-display font-semibold tabular-nums text-gold-deep dark:text-gold';
const DONE_CHIP = 'inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-success/12 px-2.5 t-meta font-display font-semibold text-success';

const StatusChip = ({ pending }: { pending: number }) =>
  pending > 0
    ? <span className={PENDING_CHIP}>{pending} pending</span>
    : <span className={DONE_CHIP}><Check size={14} aria-hidden />Done</span>;

const Figure = ({ label, value, tone }: { label: string; value: number; tone?: string }) => (
  <div className="flex min-w-0 flex-col-reverse">
    <dt className="truncate t-meta font-display text-text-muted">{label}</dt>
    <dd className={cn('t-section font-display font-bold tabular-nums', value > 0 ? (tone ?? 'text-text') : 'text-text-light')}>{value}</dd>
  </div>
);

interface ApprovalBoardCardProps {
  entry: ApprovalBoardEntry;
  days: RangeDays;
  showStore: boolean;
}

/** One checklist: how many responses came in and how many still wait. The whole card opens them, date by date. */
export const ApprovalBoardCard = memo(function ApprovalBoardCard({ entry, days, showStore }: ApprovalBoardCardProps) {
  const { name, storeName, total, pending, approved, sentBack } = entry;
  return (
    <CompactCard
      title={(
        <Link
          viewTransition
          to={responsesPath(entry, days)}
          className={cn(COMPACT_CARD_TITLE, 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-300')}
        >
          {name}
        </Link>
      )}
      tags={showStore ? <span className="truncate t-meta font-display text-text-muted max-sm:hidden">{storeName}</span> : undefined}
      phoneLine={[showStore && storeName, `${approved} of ${total} approved`, sentBack > 0 && `${sentBack} sent back`]}
      phoneAside={<StatusChip pending={pending} />}
      menu={<span className="mr-2 mt-1.5 flex max-sm:hidden"><StatusChip pending={pending} /></span>}
    >
      <dl className="mt-auto grid grid-cols-3 gap-3 border-t border-border/50 pt-3">
        <Figure label="Total" value={total} />
        <Figure label="Approved" value={approved} tone="text-success" />
        <Figure label="Sent back" value={sentBack} tone="text-danger" />
      </dl>
    </CompactCard>
  );
});
