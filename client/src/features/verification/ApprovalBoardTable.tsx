import { Fragment, memo, useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FIRST_COL_WIDTH_CLASS, NUM_CLASS, TABLE_FRAME_CLASS, TD_CLASS, TD_STICKY_CLASS, TH_CLASS, TH_CORNER_CLASS, TR_CLASS } from '../../components/dataTable';
import type { ApprovalBoardEntry, ApprovalCounts } from '../../api/checklistInstances';
import { useOrgToday } from '../checklist/useOrgToday';
import { entryKey, responsesPath, type ApprovalGroup, type RangeDays } from './approvalBoard';
import { dayHeading } from './checklistSections';

const NAME = 'min-w-0 break-words rounded-sm text-left t-card font-display outline-none transition-colors duration-150 group-hover:text-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:group-hover:text-primary-300';
const NAME_CELL = cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS);

const Count = ({ value, tone }: { value: number; tone: string }) => (
  <td className={cn(TD_CLASS, NUM_CLASS, 'font-display font-semibold', value > 0 ? tone : 'text-text-light')}>{value}</td>
);

/** The store, the latest date and the counts: the same cells for a checklist and for each store inside it. */
const FigureCells = ({ store, latestDay, today, counts }: { store: string; latestDay: string; today: string; counts: ApprovalCounts }) => {
  const { label, detail } = dayHeading(latestDay.slice(0, 10), today);
  return (
    <>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{store}</td>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{label}, {detail}</td>
      <Count value={counts.pending} tone="text-gold-deep dark:text-gold" />
      <Count value={counts.approved} tone="text-success" />
      <Count value={counts.sentBack} tone="text-danger" />
      <Count value={counts.total} tone="text-text" />
    </>
  );
};

interface EntryRowProps {
  entry: ApprovalBoardEntry;
  days: RangeDays;
  today: string;
  nested?: boolean;
}

const EntryRow = ({ entry, days, today, nested = false }: EntryRowProps) => {
  const navigate = useNavigate();
  const to = responsesPath(entry, days);
  return (
    <tr onClick={(e) => { if (!e.defaultPrevented) void navigate(to, { viewTransition: true }); }} className={TR_CLASS}>
      <td className={cn(NAME_CELL, nested && 'pl-9')}>
        <Link viewTransition to={to} aria-label={`${entry.name}, ${entry.storeName}`} className={cn(NAME, 'line-clamp-2', nested ? 'font-medium text-text-secondary' : 'font-semibold text-text')}>
          {entry.name}
        </Link>
      </td>
      <FigureCells store={entry.storeName} latestDay={entry.latestDay} today={today} counts={entry} />
    </tr>
  );
};

interface ApprovalBoardTableProps {
  groups: readonly ApprovalGroup[];
  days: RangeDays;
}

/** The checklists as rows: name, store, the latest date and the counts. One with several stores keeps a row for each under its total. */
export const ApprovalBoardTable = memo(function ApprovalBoardTable({ groups, days }: ApprovalBoardTableProps) {
  const today = useOrgToday();
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = useCallback((key: string) => setClosed((prev) => {
    const next = new Set(prev);
    if (!next.delete(key)) next.add(key);
    return next;
  }), []);
  return (
    <div className={TABLE_FRAME_CLASS}>
      <table className="w-full min-w-[48rem] border-collapse">
        <caption className="sr-only">Checklists sent in for approval</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>Checklist</th>
            <th scope="col" className={TH_CLASS}>Store</th>
            <th scope="col" className={TH_CLASS}>Latest date</th>
            {['Pending', 'Approved', 'Sent back', 'Total'].map((label) => <th key={label} scope="col" className={cn(TH_CLASS, 'text-right')}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const { key, name, stores, latestDay } = group;
            if (stores.length === 1) return <EntryRow key={key} entry={stores[0]} days={days} today={today} />;
            const open = !closed.has(key);
            return (
              <Fragment key={key}>
                <tr onClick={() => toggle(key)} className={TR_CLASS}>
                  <td className={NAME_CELL}>
                    <button type="button" aria-expanded={open} className={cn(NAME, 'flex cursor-pointer items-center gap-2 font-semibold text-text')}>
                      <ChevronDown size={16} aria-hidden className={cn('shrink-0 text-text-muted transition-transform duration-200 ease-out motion-reduce:transition-none', !open && '-rotate-90')} />
                      <span className="line-clamp-2">{name}</span>
                    </button>
                  </td>
                  <FigureCells store={`${stores.length} stores`} latestDay={latestDay} today={today} counts={group} />
                </tr>
                {open && stores.map((entry) => <EntryRow key={entryKey(entry)} nested entry={entry} days={days} today={today} />)}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});
