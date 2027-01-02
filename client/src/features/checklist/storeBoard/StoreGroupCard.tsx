import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapse, CompactCard, COMPACT_CARD_NAME } from '../../../components';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';
import { RunName } from '../instance/RunName';

const STORES_SHOWN = 3;
const ROW = 'flex min-h-11 w-full items-center gap-2 border-t border-border/50 px-3 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50 sm:px-4 [-webkit-tap-highlight-color:transparent]';

export interface StoreLine {
  key: string;
  storeName: string;
  to: string;
  /** What its figures say. */
  line: string;
  chip: ReactNode;
}

const StoreRows = ({ stores }: { stores: readonly StoreLine[] }) => (
  <ul>
    {stores.map(({ key, storeName, to, line, chip }) => (
      <li key={key}>
        <Link viewTransition to={to} className={cn(ROW, 'py-2')}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate t-card font-display font-semibold text-text">{storeName}</span>
            <span className="truncate t-meta font-display text-text-muted">{line}</span>
          </span>
          {chip}
          <ChevronRight size={16} aria-hidden className="shrink-0 text-text-light" />
        </Link>
      </li>
    ))}
  </ul>
);

interface StoreGroupCardProps {
  name: string;
  line: string;
  chip: ReactNode;
  stores: readonly StoreLine[];
}

/** One checklist that several stores send in: the total on top and a row for each store, which opens that store's dates. */
export const StoreGroupCard = ({ name, line, chip, stores }: StoreGroupCardProps) => {
  const [open, setOpen] = useKeptOnBack(`stores-of-${name}`, false);
  const moreId = useId();
  const more = stores.slice(STORES_SHOWN);
  const summary = `${stores.length} stores · ${line}`;
  return (
    <CompactCard
      title={<span className={cn(COMPACT_CARD_NAME, 'text-text')}><RunName name={name} /></span>}
      tags={<span className="t-meta font-display text-text-muted">{summary}</span>}
      phoneLine={[summary]}
      phoneAside={chip}
      menu={<span className="mr-2 mt-1.5 flex max-sm:hidden">{chip}</span>}
      nested={(
        <div>
          <StoreRows stores={stores.slice(0, STORES_SHOWN)} />
          {more.length > 0 && (
            <>
              <Collapse id={moreId} open={open}><StoreRows stores={more} /></Collapse>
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
};
