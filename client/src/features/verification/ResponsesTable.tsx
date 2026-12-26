import { memo } from 'react';
import { Check, CornerUpLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NUM_CLASS, TABLE_FRAME_CLASS, TD_CLASS, TD_STICKY_CLASS, TH_CLASS, TH_CORNER_CLASS, TR_CLASS, activateOnKey } from '../../components/dataTable';
import { haptic } from '../../lib/haptics';
import { complianceToneClass, formatTimeOnly } from '../checklist/checklistDisplay';
import { FULL_DATE, parseAt } from './decisionDisplay';
import type { ResponseState } from './responseState';
import { issueLabel, scoreOf } from './runFacts';
import { StateTag } from './StateTag';
import type { ChecklistRow } from './verificationModel';

const ICON_BUTTON = 'flex size-9 pointer-coarse:size-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40';
// A phone is too narrow to keep the name pinned and still read the other columns.
const NAME_CELL = 'max-sm:static min-w-44 max-w-64';

export interface ResponseLine {
  row: ChecklistRow;
  heading: string;
  /** Pending: this viewer decides on it. */
  state: ResponseState | 'pending';
}

interface ResponsesTableProps {
  name: string;
  storeName: string;
  lines: readonly ResponseLine[];
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
}

/** One checklist's responses as rows: which checklist, where, which date, who filled it, how it scored and what was decided. */
export const ResponsesTable = memo(function ResponsesTable({ name, storeName, lines, onOpen, onApprove, onSendBack }: ResponsesTableProps) {
  const anyPending = lines.some((line) => line.state === 'pending');
  return (
    <div className={TABLE_FRAME_CLASS}>
      <table className="w-full min-w-[64rem] border-collapse">
        <caption className="sr-only">Responses to {name}, {storeName}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS, 'max-sm:left-auto max-sm:z-20')}>Checklist</th>
            <th scope="col" className={TH_CLASS}>Store</th>
            <th scope="col" className={TH_CLASS}>Date</th>
            <th scope="col" className={TH_CLASS}>Filled by</th>
            <th scope="col" className={TH_CLASS}>Sent at</th>
            <th scope="col" className={cn(TH_CLASS, 'text-right')}>Score</th>
            <th scope="col" className={TH_CLASS}>Issues</th>
            <th scope="col" className={TH_CLASS}>Status</th>
            <th scope="col" className={TH_CLASS}>Checked by</th>
            {anyPending && <th scope="col" className={TH_CLASS}><span className="sr-only">Decide</span></th>}
          </tr>
        </thead>
        <tbody>
          {lines.map(({ row, heading, state }) => {
            const { id, instance, risk, assigneeNames } = row;
            const score = Math.round(scoreOf(risk));
            const issue = issueLabel(risk);
            const checkedAt = instance.verifiedAt ? parseAt(instance.verifiedAt) : null;
            const decided = state === 'approved' || state === 'sent_back';
            return (
              <tr key={id} data-queue-row={state === 'pending' ? id : undefined} tabIndex={0} onClick={() => onOpen(id)} onKeyDown={activateOnKey(() => onOpen(id))} className={TR_CLASS}>
                <td className={cn(TD_CLASS, TD_STICKY_CLASS, NAME_CELL)}><span className="line-clamp-2 break-words t-card font-display font-semibold text-text">{name}</span></td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{storeName}</td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap font-display font-semibold text-text')}>{heading}</td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{instance.submittedByName ?? assigneeNames[0] ?? 'Unassigned'}</td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap tabular-nums')}>{instance.submittedAt ? formatTimeOnly(instance.submittedAt) : '–'}</td>
                <td className={cn(TD_CLASS, NUM_CLASS, 'font-display font-bold', complianceToneClass(score))}>{score}%</td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap', issue ? 'text-text' : 'text-text-muted')}>{issue ?? 'None'}</td>
                <td className={TD_CLASS}><StateTag state={state} /></td>
                <td className={cn(TD_CLASS, 'whitespace-nowrap')} title={decided && checkedAt ? FULL_DATE.format(checkedAt) : undefined}>{(decided && instance.verifiedByName) || '–'}</td>
                {anyPending && (
                  <td className={cn(TD_CLASS, 'w-28 py-1')} onClick={(e) => e.stopPropagation()}>
                    {state === 'pending' && (
                      <div className="flex justify-end gap-2">
                        <button type="button" title="Send back" aria-label={`Send back ${heading}`} onClick={() => onSendBack(id)} className={cn(ICON_BUTTON, 'text-danger hover:border-danger/40 hover:bg-danger/10')}>
                          <CornerUpLeft size={16} aria-hidden />
                        </button>
                        <button type="button" title="Approve" aria-label={`Approve ${heading}`} onClick={() => { haptic('tap'); onApprove(id); }} className={cn(ICON_BUTTON, 'text-success hover:border-success/50 hover:bg-success/10')}>
                          <Check size={16} aria-hidden />
                        </button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});
