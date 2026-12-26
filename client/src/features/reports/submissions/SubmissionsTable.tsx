import { memo, type ReactNode } from 'react';
import { CalendarDays, Store as StoreIcon, UserRound, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, NUM_CLASS, TableSkeleton, activateOnKey } from '../../../components/dataTable';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import type { ChecklistSubmissionRow } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL } from '../../checklist/recurrenceRegistry';
import { ComplianceBar, ReportBadge } from './ReportBadge';
import { formatDay, formatRunPeriod, formatTime, shortSubmissionId, submissionResult, submissionStatusOf, type SubmissionStatusFields } from './submissionFormat';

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

export const SubmissionStatusTag = ({ row }: { row: SubmissionStatusFields }) => {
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

const openLabel = (r: ChecklistSubmissionRow) => `Open report ${shortSubmissionId(r.id)}, ${r.title}, ${r.storeName}`;

/** A phone card: what was filled, where and when, its status and score; the rest is one tap away in the report. */
const SubmissionCard = ({ row: r, onOpen }: { row: ChecklistSubmissionRow; onOpen: (row: ChecklistSubmissionRow) => void }) => {
  const result = submissionResult(r);
  return (
  <li>
    <button
      type="button"
      onClick={() => onOpen(r)}
      aria-label={openLabel(r)}
      className="flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl border border-border/60 bg-surface p-3 text-left outline-none transition-all duration-200 ease-out hover:border-primary-400/60 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 min-w-0 t-card font-display font-semibold leading-snug text-text">{r.title}</span>
        <SubmissionStatusTag row={r} />
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta text-text-secondary">
        <CardFact icon={CalendarDays}>{formatRunPeriod(r.periodStart, r.periodEnd)}</CardFact>
        <CardFact icon={StoreIcon}>{r.storeName}</CardFact>
        {r.submittedByName && <CardFact icon={UserRound}>{r.submittedByName}</CardFact>}
      </span>
      {result.pct === null ? (
        <span className="t-meta text-text-muted">{result.audit ? 'No audit score yet' : 'No scoring rules'}</span>
      ) : (
        <span className="flex flex-col gap-1 t-meta">
          {result.audit && <span className="font-display font-semibold text-text-secondary">Audit score</span>}
          <span className="flex items-center gap-2">
            <span className={cn('w-11 shrink-0 font-display font-bold tabular-nums', complianceToneClass(result.pct))}>{result.pct}%</span>
            <ComplianceBar pct={result.pct} className="flex-1" />
            <span className="shrink-0 font-semibold tabular-nums text-text-secondary">{result.detail}</span>
          </span>
        </span>
      )}
      <span className="flex items-center justify-between gap-2 border-t border-border/50 pt-2 t-meta">
        <span className="font-mono font-semibold text-primary-700 dark:text-primary-300">{shortSubmissionId(r.id)}</span>
        {r.nonCompliant > 0 ? (
          <span className="font-semibold text-danger">{r.nonCompliant} not compliant</span>
        ) : r.completedAt ? (
          <time dateTime={r.completedAt} className="text-text-muted">{formatDay(r.completedAt)}, {formatTime(r.completedAt)}</time>
        ) : null}
      </span>
    </button>
  </li>
  );
};

const CardFact = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <span className="flex min-w-0 items-center gap-1.5">
    <Icon className="size-3.5 shrink-0 text-text-muted" aria-hidden="true" />
    <span className="min-w-0">{children}</span>
  </span>
);

/** Cards on a phone, the full table from `sm` up. */
const SubmissionsTableComponent = ({ rows, onOpen }: SubmissionsTableProps) => (
  <>
    <ul aria-label="Checklist submissions" className="flex flex-col gap-2 sm:hidden">
      {rows.map((r) => <SubmissionCard key={r.id} row={r} onOpen={onOpen} />)}
    </ul>
    <div className="hidden sm:block">
      <div className={TABLE_FRAME_CLASS}>
        <table className="w-full min-w-[84rem] border-separate border-spacing-0">
          <caption className="sr-only">Checklist submissions</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS, 'border-r border-white/20 py-2.5')}>Submission</th>
              {HEADERS.map((h) => (
                <th key={h.label} scope="col" className={cn(TH_CLASS, 'py-2.5', h.num && 'text-right')}>{h.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const open = () => onOpen(r);
              const result = submissionResult(r);
              return (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onClick={open}
                  onKeyDown={activateOnKey(open)}
                  className={cn(TR_CLASS, 'border-b-0 [&>td]:border-t [&>td]:border-border/40 first:[&>td]:border-t-0')}
                  aria-label={openLabel(r)}
                >
                  <td className={cn(CELL, TD_STICKY_CLASS, 'border-r border-border whitespace-nowrap')}>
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
                    {result.pct === null ? (
                      <span className="text-text-muted">{result.audit ? 'Audit, not scored' : 'No rules'}</span>
                    ) : (
                      <span className="flex flex-col gap-1">
                        <span className="flex items-baseline gap-1.5">
                          <span className={cn('font-display font-bold tabular-nums', complianceToneClass(result.pct))}>{result.pct}%</span>
                          {result.audit && <span className="font-display font-semibold text-text-muted">Audit</span>}
                        </span>
                        <ComplianceBar pct={result.pct} />
                      </span>
                    )}
                  </td>
                  <td className={cn(CELL, NUM_CLASS, 'whitespace-nowrap font-semibold text-text')}>{result.count}{result.audit && result.count !== '-' && <span className="font-medium text-text-muted"> pts</span>}</td>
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
    </div>
  </>
);

export const SubmissionsTable = memo(SubmissionsTableComponent);

export const SubmissionsSkeleton = () => (
  <>
    <div role="status" aria-label="Loading submissions" className="flex flex-col gap-2 sm:hidden">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-xl border border-border/60 bg-surface p-3">
          <span className="flex items-start justify-between gap-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </span>
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </div>
    <div className="hidden sm:block">
      <TableSkeleton rows={10} label="Loading submissions" />
    </div>
  </>
);
