import { memo } from 'react';
import { cn } from '@/lib/utils';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, NUM_CLASS, activateOnKey } from '../../../components/dataTable';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import type { ChecklistSubmissionRow } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL } from '../../checklist/recurrenceRegistry';
import { ComplianceBar, ReportBadge } from './ReportBadge';
import { formatDay, formatRunPeriod, formatTime, shortSubmissionId, submissionStatusOf } from './submissionFormat';

interface SubmissionsTableProps {
  rows: ChecklistSubmissionRow[];
  onOpen: (row: ChecklistSubmissionRow) => void;
}

const HEADERS: { label: string; num?: boolean }[] = [
  { label: 'Checklist' },
  { label: 'Store' },
  { label: 'Submitted for' },
  { label: 'Submitted by' },
  { label: 'Started' },
  { label: 'Completed' },
  { label: 'Status' },
  { label: 'Compliance' },
  { label: 'Score', num: true },
  { label: 'Not compliant', num: true },
  { label: 'N/A', num: true },
  { label: 'Reviewed by' },
];


const CELL = cn(TD_CLASS, 'py-2 pointer-coarse:py-2.5');

export const SubmissionStatusTag = ({ row }: { row: Pick<ChecklistSubmissionRow, 'verificationStatus' | 'sentBackAt' | 'submittedAt' | 'answered'> }) => {
  const status = submissionStatusOf(row);
  return <ReportBadge tone={status.tone} icon={status.icon} label={status.label} />;
};

/** Date on top, time underneath: half the width of one long line, and easy to scan down a column. */
const When = ({ iso }: { iso: string | null }) =>
  iso ? (
    <time dateTime={iso} className="flex flex-col whitespace-nowrap leading-tight">
      <span className="text-text">{formatDay(iso)}</span>
      <span className="text-text-muted">{formatTime(iso)}</span>
    </time>
  ) : (
    <span className="text-text-muted">-</span>
  );

const SubmissionsTableComponent = ({ rows, onOpen }: SubmissionsTableProps) => (
  <div className={TABLE_FRAME_CLASS}>
    <table className="w-full min-w-[84rem] border-separate border-spacing-0">
      <caption className="sr-only">Checklist submissions</caption>
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS, 'py-2.5')}>Submission</th>
          {HEADERS.map((h) => (
            <th key={h.label} scope="col" className={cn(TH_CLASS, 'py-2.5', h.num && 'text-right')}>{h.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const open = () => onOpen(r);
          return (
            <tr
              key={r.id}
              tabIndex={0}
              onClick={open}
              onKeyDown={activateOnKey(open)}
              className={cn(TR_CLASS, 'border-b-0 [&>td]:border-t [&>td]:border-border/40 first:[&>td]:border-t-0')}
              aria-label={`Open report ${shortSubmissionId(r.id)}, ${r.title}, ${r.storeName}`}
            >
              <td className={cn(CELL, TD_STICKY_CLASS, 'whitespace-nowrap')}>
                <span className="font-mono font-semibold tracking-tight text-primary-700 underline-offset-2 group-hover:underline dark:text-primary-300" title={r.id}>
                  {shortSubmissionId(r.id)}
                </span>
              </td>
              <td className={cn(CELL, 'min-w-60 max-w-[22rem]')}>
                <span className="flex flex-col gap-0.5">
                  <span className="line-clamp-2 leading-snug font-display font-semibold text-text" title={r.title}>{r.title}</span>
                  <span className="text-text-muted">{RECURRENCE_LABEL[r.recurrence as ChecklistRecurrence] ?? r.recurrence}</span>
                </span>
              </td>
              <td className={cn(CELL, 'min-w-36')}>
                <span className="flex flex-col gap-0.5">
                  <span className="line-clamp-1 leading-snug text-text" title={r.storeName}>{r.storeName}</span>
                  {r.storeCode && <span className="font-mono text-text-muted">{r.storeCode}</span>}
                </span>
              </td>
              <td className={cn(CELL, 'whitespace-nowrap text-text')}>{formatRunPeriod(r.periodStart, r.periodEnd)}</td>
              <td className={cn(CELL, 'min-w-32')}>{r.submittedByName ?? <span className="text-text-muted">-</span>}</td>
              <td className={CELL}><When iso={r.startedAt} /></td>
              <td className={CELL}><When iso={r.completedAt} /></td>
              <td className={CELL}><SubmissionStatusTag row={r} /></td>
              <td className={cn(CELL, 'w-32')}>
                {r.compliancePct === null ? (
                  <span className="text-text-muted">No rules</span>
                ) : (
                  <span className="flex flex-col gap-1">
                    <span className={cn('font-display font-bold tabular-nums', complianceToneClass(r.compliancePct))}>{r.compliancePct}%</span>
                    <ComplianceBar pct={r.compliancePct} />
                  </span>
                )}
              </td>
              <td className={cn(CELL, NUM_CLASS, 'whitespace-nowrap font-semibold text-text')}>{r.scored ? `${r.compliant} / ${r.scored}` : '-'}</td>
              <td className={cn(CELL, NUM_CLASS)}>
                {r.nonCompliant > 0 ? <ReportBadge tone="bad" label={String(r.nonCompliant)} className="tabular-nums" /> : <span className="text-text-muted">0</span>}
              </td>
              <td className={cn(CELL, NUM_CLASS, r.notApplicable === 0 && 'text-text-muted')}>{r.notApplicable}</td>
              <td className={cn(CELL, 'min-w-36')}>
                {r.verifiedByName ? (
                  <span className="flex flex-col leading-tight">
                    <span className="text-text">{r.verifiedByName}</span>
                    {r.verifiedAt && <span className="whitespace-nowrap text-text-muted">{formatDay(r.verifiedAt)}, {formatTime(r.verifiedAt)}</span>}
                  </span>
                ) : (
                  <span className="text-text-muted">Not yet</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export const SubmissionsTable = memo(SubmissionsTableComponent);
