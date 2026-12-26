import { memo, useId, useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapse, CompactCard, COMPACT_CARD_NAME } from '../../components';
import type { ApprovalBoardEntry } from '../../api/checklistInstances';
import { entryKey, responsesPath, type ApprovalGroup, type RangeDays } from './approvalBoard';
import { PendingChip } from './PendingChip';

const STORES_SHOWN = 3;
const ROW = 'flex min-h-11 w-full items-center gap-2 border-t border-border/50 px-3 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50 sm:px-4 [-webkit-tap-highlight-color:transparent]';

const progressLine = ({ approved, total, sentBack }: Pick<ApprovalGroup, 'approved' | 'total' | 'sentBack'>) =>
  [`${approved} of ${total} approved`, sentBack > 0 && `${sentBack} sent back`].filter(Boolean).join(' · ');

const StoreRows = ({ stores, days }: { stores: readonly ApprovalBoardEntry[]; days: RangeDays }) => (
  <ul>
    {stores.map((store) => (
      <li key={entryKey(store)}>
        <Link viewTransition to={responsesPath(store, days)} className={cn(ROW, 'py-2')}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate t-card font-display font-semibold text-text">{store.storeName}</span>
            <span className="truncate t-meta font-display text-text-muted">{progressLine(store)}</span>
          </span>
          <PendingChip pending={store.pending} />
          <ChevronRight size={16} aria-hidden className="shrink-0 text-text-light" />
        </Link>
      </li>
    ))}
  </ul>
);

interface StoreGroupCardProps {
  group: ApprovalGroup;
  days: RangeDays;
}

/** One checklist that several stores send in: the total on top and a row for each store, which opens that store's responses. */
export const StoreGroupCard = memo(function StoreGroupCard({ group, days }: StoreGroupCardProps) {
  const { name, stores, pending } = group;
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const more = stores.slice(STORES_SHOWN);
  const summary = `${stores.length} stores · ${progressLine(group)}`;
  return (
    <CompactCard
      title={<span className={cn(COMPACT_CARD_NAME, 'text-text')}>{name}</span>}
      tags={<span className="t-meta font-display text-text-muted">{summary}</span>}
      phoneLine={[summary]}
      phoneAside={<PendingChip pending={pending} />}
      menu={<span className="mr-2 mt-1.5 flex max-sm:hidden"><PendingChip pending={pending} /></span>}
      nested={(
        <div>
          <StoreRows stores={stores.slice(0, STORES_SHOWN)} days={days} />
          {more.length > 0 && (
            <>
              <Collapse id={moreId} open={open}><StoreRows stores={more} days={days} /></Collapse>
              <button type="button" aria-expanded={open} aria-controls={moreId} onClick={() => setOpen(!open)} className={cn(ROW, 'cursor-pointer justify-center t-meta font-display font-semibold text-text-secondary')}>
                {open ? 'Show fewer' : `${more.length} more ${more.length === 1 ? 'store' : 'stores'}`}
                <ChevronDown size={16} aria-hidden className={cn('transition-transform duration-200 ease-out motion-reduce:transition-none', open && 'rotate-180')} />
              </button>
            </>
          )}
        </div>
      )}
    />
  );
});
