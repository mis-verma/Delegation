import { memo } from 'react';
import { Link, useNavigate } from 'react-router';
import { cn } from '@/lib/utils';
import { FIRST_COL_WIDTH_CLASS, NUM_CLASS, TABLE_FRAME_CLASS, TD_CLASS, TD_STICKY_CLASS, TH_CLASS, TH_CORNER_CLASS, TR_CLASS } from '../../components/dataTable';
import type { ApprovalBoardEntry } from '../../api/checklistInstances';
import { useOrgToday } from '../checklist/useOrgToday';
import { responsesPath, type RangeDays } from './approvalBoard';
import { dayHeading } from './checklistSections';

const Count = ({ value, tone }: { value: number; tone: string }) => (
  <td className={cn(TD_CLASS, NUM_CLASS, 'font-display font-semibold', value > 0 ? tone : 'text-text-light')}>{value}</td>
);

interface ApprovalBoardTableProps {
  entries: readonly ApprovalBoardEntry[];
  days: RangeDays;
}

/** The checklists as rows: name, store, the latest date and the counts. A row opens its responses. */
export const ApprovalBoardTable = memo(function ApprovalBoardTable({ entries, days }: ApprovalBoardTableProps) {
  const navigate = useNavigate();
  const today = useOrgToday();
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
          {entries.map((entry) => {
            const to = responsesPath(entry, days);
            const { label, detail } = dayHeading(entry.latestDay.slice(0, 10), today);
            return (
              <tr key={`${entry.definitionId}|${entry.storeId}`} onClick={(e) => { if (!e.defaultPrevented) void navigate(to, { viewTransition: true }); }} className={TR_CLASS}>
                <td className={cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS)}>
                  <Link viewTransition to={to} className="line-clamp-2 break-words rounded-sm t-card font-display font-semibold text-text outline-none transition-colors duration-150 group-hover:text-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:group-hover:text-primary-300">
                    {entry.name}
                  </Link>
                </td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{entry.storeName}</td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{label}, {detail}</td>
                <Count value={entry.pending} tone="text-gold-deep dark:text-gold" />
                <Count value={entry.approved} tone="text-success" />
                <Count value={entry.sentBack} tone="text-danger" />
                <Count value={entry.total} tone="text-text" />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});
