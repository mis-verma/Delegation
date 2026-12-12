import { memo } from 'react';
import { cn } from '@/lib/utils';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, NUM_CLASS, activateOnKey } from '../../../components/dataTable';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import type { ChecklistSubmissionRow } from '../../../api/checklistReports';
import { SUBMISSION_TONE_CLASS, formatDateTime, formatPeriod, shortSubmissionId, submissionStatusOf } from './submissionFormat';

interface SubmissionsTableProps {
  rows: ChecklistSubmissionRow[];
  onOpen: (row: ChecklistSubmissionRow) => void;
}

const HEADERS: { label: string; num?: boolean }[] = [
  { label: 'Checklist' },
  { label: 'Submitted for' },
  { label: 'Store' },
  { label: 'Submitted by' },
  { label: 'Started' },
  { label: 'Completed' },
  { label: 'Status' },
  { label: 'Compliance', num: true },
  { label: 'Score', num: true },
  { label: 'Not compliant', num: true },
  { label: 'N/A', num: true },
  { label: 'Reviewer' },
  { label: 'Reviewed at' },
];

export const SubmissionStatusTag = ({ row }: { row: Pick<ChecklistSubmissionRow, 'verificationStatus' | 'sentBackAt' | 'submittedAt' | 'answered'> }) => {
  const status = submissionStatusOf(row);
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center rounded-full border px-2 t-meta font-display font-bold leading-none whitespace-nowrap', SUBMISSION_TONE_CLASS[status.tone])}>
      {status.label}
    </span>
  );
};

const SubmissionsTableComponent = ({ rows, onOpen }: SubmissionsTableProps) => (
  <div className={TABLE_FRAME_CLASS}>
    <table className="w-full min-w-[96rem] border-separate border-spacing-0">
      <caption className="sr-only">Checklist submissions</caption>
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>Submission ID</th>
          {HEADERS.map((h) => (
            <th key={h.label} scope="col" className={cn(TH_CLASS, h.num && 'text-right')}>{h.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const open = () => onOpen(r);
          return (
            <tr key={r.id} tabIndex={0} onClick={open} onKeyDown={activateOnKey(open)} className={cn(TR_CLASS, 'border-b-0 [&>td]:border-t [&>td]:border-border/40 first:[&>td]:border-t-0')} aria-label={`Open report ${shortSubmissionId(r.id)}, ${r.title}, ${r.storeName}`}>
              <td className={cn(TD_CLASS, TD_STICKY_CLASS, 'whitespace-nowrap')}>
                <span className="font-mono font-semibold text-primary-700 underline-offset-2 group-hover:underline dark:text-primary-300" title={r.id}>
                  {shortSubmissionId(r.id)}
                </span>
              </td>
              <td className={cn(TD_CLASS, 'min-w-56 max-w-80')}>
                <span className="line-clamp-2 leading-snug font-display font-semibold text-text">{r.title}</span>
              </td>
              <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{formatPeriod(r.periodStart, r.periodEnd)}</td>
              <td className={cn(TD_CLASS, 'min-w-40')}>
                <span className="line-clamp-2 leading-snug">{r.storeName}{r.storeCode ? ` (${r.storeCode})` : ''}</span>
              </td>
              <td className={cn(TD_CLASS, 'min-w-36')}>{r.submittedByName ?? '-'}</td>
              <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{formatDateTime(r.startedAt)}</td>
              <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{formatDateTime(r.completedAt)}</td>
              <td className={TD_CLASS}><SubmissionStatusTag row={r} /></td>
              <td className={cn(TD_CLASS, NUM_CLASS, 'font-display font-bold')}>
                {r.compliancePct === null ? <span className="text-text-muted">-</span> : <span className={complianceToneClass(r.compliancePct)}>{r.compliancePct}%</span>}
              </td>
              <td className={cn(TD_CLASS, NUM_CLASS, 'whitespace-nowrap')}>{r.scored ? `${r.compliant} / ${r.scored}` : '-'}</td>
              <td className={cn(TD_CLASS, NUM_CLASS, r.nonCompliant > 0 && 'font-semibold text-danger')}>{r.nonCompliant}</td>
              <td className={cn(TD_CLASS, NUM_CLASS)}>{r.notApplicable}</td>
              <td className={cn(TD_CLASS, 'min-w-36')}>{r.verifiedByName ?? '-'}</td>
              <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{formatDateTime(r.verifiedAt)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export const SubmissionsTable = memo(SubmissionsTableComponent);
