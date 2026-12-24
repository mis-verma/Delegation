import { memo } from 'react';
import type { ApprovalKind } from '../../../api/reports';
import { exportPct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { formatWholePct } from '../../../lib/percent';
import { FigureStrip, type StripFigure } from '../../dashboard/FigureStrip';
import { useDashboardSummaries } from '../../dashboard/useDashboardSummaries';
import { useCanOpen } from '../../owner/useReadOnlyViewer';
import { formatDuration, overTone } from './analyticsDisplay';
import { SectionExport } from './ExportRegistry';
import { useApprovalTatQuery } from './useAnalyticsQueries';

const KINDS: readonly ApprovalKind[] = ['checklist', 'ticket', 'delegation'];
const KIND_LABEL: Record<ApprovalKind, string> = { checklist: 'Checklists', ticket: 'Tickets', delegation: 'Delegations' };

interface LiveFiguresProps {
  from: string;
  to: string;
}

/** Where the organisation stands right now. Only the time to decide, inside the approvals figure, follows the period above. */
export const LiveFigures = memo(({ from, to }: LiveFiguresProps) => {
  const canOpen = useCanOpen();
  const { kpi } = useDashboardSummaries();
  const approvals = useApprovalTatQuery(from, to);
  const tat = approvals.data;
  const waiting = tat?.waiting.total;

  const tasks = kpi.tasks.data;
  const tickets = kpi.tickets.data;
  const runs = kpi.orgChecklistToday.data;
  const workLoading = (kpi.tasks.isPending && !tasks) || (kpi.tickets.isPending && !tickets);
  const workFailed = (!tasks && kpi.tasks.isError) || (!tickets && kpi.tickets.isError);
  const late = (tasks?.overdue ?? 0) + (tickets?.overdue ?? 0) + (runs?.missed ?? 0);
  const linkTo = (href: string) => (canOpen(href) ? href : undefined);
  const approvalNotes = [
    waiting && (waiting.over24h > 0 ? `${waiting.over24h} over 24 hours` : 'None delayed'),
    tat?.avgDecisionHours != null && `${formatDuration(tat.avgDecisionHours)} to decide`,
  ].filter(Boolean);

  const figures: StripFigure[] = [
    {
      key: 'checklists',
      label: 'Checklists done today',
      short: 'Done today',
      value: runs?.completionPct ?? null,
      format: formatWholePct,
      caption: runs && `${runs.completed} of ${runs.total} runs`,
      to: linkTo('/checklists/team?status=completed'),
      loading: kpi.orgChecklistToday.isPending && !runs,
      failed: !runs && kpi.orgChecklistToday.isError,
    },
    {
      key: 'approvals',
      label: 'Waiting for approval',
      short: 'To approve',
      value: waiting?.now ?? null,
      tone: waiting?.over24h ? 'bad' : 'plain',
      caption: approvalNotes.join(', '),
      to: linkTo('/?tab=approvals'),
      loading: approvals.isPending,
      failed: approvals.isError && !tat,
    },
    {
      key: 'late',
      label: 'Late work',
      short: 'Late',
      value: late,
      tone: overTone(late),
      caption: 'Tickets, delegations, checklists',
      to: linkTo('/?tab=attention'),
      loading: workLoading,
      failed: workFailed,
    },
    {
      key: 'open',
      label: 'Open work',
      short: 'Open',
      value: (tasks?.pending ?? 0) + (tickets?.pending ?? 0),
      caption: 'Tickets and delegations',
      to: linkTo('/tasks?quickFilter=pending'),
      loading: workLoading,
      failed: workFailed,
    },
  ];

  const exportRows = (): TableRows => {
    if (!tat) return [['Figure', 'Value']];
    const row = (label: string, waiting: { now: number; over24h: number }, counts: { met: number; breached: number; pending: number }, average: number | null) =>
      [label, waiting.now, waiting.over24h, counts.met, counts.breached, counts.pending, average == null ? null : Math.round(average * 10) / 10];
    return [
      ['Kind', 'Waiting now', 'Waiting over 24 hours', 'Decided within 24 hours', 'Decided after 24 hours', 'Still waiting, inside 24 hours', 'Average decision time (hours)'],
      ...KINDS.map((k) => row(KIND_LABEL[k], tat.waiting[k], tat.byKind[k], tat.avgDecisionHoursByKind[k])),
      row('All', tat.waiting.total, tat, tat.avgDecisionHours),
      [],
      ['Decided within 24 hours %', exportPct(tat.rate)],
    ];
  };

  return (
    <>
      <FigureStrip label="Right now" figures={figures} />
      <SectionExport
        disabled={!tat}
        aria-label="Export the approval figures"
        filename="overview-waiting-for-approval"
        sheetName="Approvals"
        title={exportTitle({ what: 'Overview, waiting for approval', from, to })}
        getRows={exportRows}
      />
    </>
  );
});
LiveFigures.displayName = 'LiveFigures';
