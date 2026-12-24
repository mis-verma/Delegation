import { SectionExport } from './ExportRegistry';
import { memo, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShieldCheck, type LucideIcon } from 'lucide-react';
import { FigureStrip, type StripFigure } from '../../dashboard/FigureStrip';
import { figureToneOf } from '../../dashboard/scoreTone';
import { DeltaBadge } from '../../../components/deltaBadge/DeltaBadge';
import { formatPctFixed } from '../../../lib/percent';
import { DrilldownModal, type DrilldownRow } from '../../dashboard/DrilldownModal';
import { InlineError } from '../../../components';
import { exportPct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { useAuth } from '../../../context/AuthContext';
import { ticketApi } from '../../../api/ticket';
import { reportApi } from '../../../api/reports';
import { checklistDrillHref, overdueDelegationsHref } from '../../dashboard/scoreDrill';
import { HowCalculated } from '../../scores/HowCalculated';
import { MODULE_LABEL, SCORE_LABEL } from '../../../lib/scoreLabels';
import { useOverviewScores } from './useOverviewScores';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { useTicketOwnerStatsQuery, useTaskOwnerStatsQuery } from './useAnalyticsQueries';
import { countTrend, NO_TREND, overTone, periodHeading, rateTrend, shiftDay, spanDays, trendDelta } from './analyticsDisplay';
import type { GroupBy } from './GroupByControl';
import type { Ticket } from '../../../api/ticket';
import { useCanOpen } from '../../owner/useReadOnlyViewer';

export type SummarySection = 'delegations' | 'store-checklists';

interface AnalyticsSummaryStripProps {
  groupBy: GroupBy;
  from?: string;
  to?: string;
  onViewSection: (section: SummarySection) => void;
  isOrgWideRole: boolean;
  windowFrom?: string;
  windowTo?: string;
}

const DRILLDOWN_FETCH_LIMIT = 8;

const ticketRow = (t: Ticket): DrilldownRow => ({
  id: t.id,
  title: t.title,
  link: `/tickets?open=${t.id}`,
  createdAt: t.createdAt,
  completed: t.status === 'CLOSED',
  overdue: t.isOverdue && t.status !== 'CLOSED',
});

type DrilldownKind = 'on-time' | 'overdue';

const DRILLDOWN_META: Record<DrilldownKind, { title: string; icon: LucideIcon }> = {
  'on-time': { title: 'Tickets closed on time', icon: ShieldCheck },
  overdue: { title: 'Overdue tickets', icon: AlertTriangle },
};

const TICKETS_ON_TIME = `${MODULE_LABEL.ticket} ${SCORE_LABEL.onTime.toLowerCase()}`;
const CHECKLISTS_NOT_DONE = `${MODULE_LABEL.checklist} ${SCORE_LABEL.notDone.toLowerCase()}`;
const CHECKLISTS_COMPLETION = `${MODULE_LABEL.checklist} ${SCORE_LABEL.completion.toLowerCase()}`;
const DELEGATIONS_COMPLETION = `${MODULE_LABEL.delegation} ${SCORE_LABEL.completion.toLowerCase()}`;

const AnalyticsSummaryStripBase = ({ groupBy, from, to, onViewSection, isOrgWideRole, windowFrom, windowTo }: AnalyticsSummaryStripProps) => {
  const { token, user } = useAuth();
  const canOpen = useCanOpen();
  const canOpenTickets = canOpen('/tickets');
  const [drilldownKind, setDrilldownKind] = useState<DrilldownKind | null>(null);

  const overdue = useTicketOwnerStatsQuery('org');

  const overdueDelegations = useTaskOwnerStatsQuery('org');
  const overdueDelegationCount = overdueDelegations.data?.[0]?.overdueCount;

  const scores = useOverviewScores(windowFrom, windowTo);
  const dayFrom = scores.win?.from;
  const dayTo = scores.win?.to;
  const windowText = scores.win?.label ?? '';
  const checklist = scores.total?.checklist;
  const ticket = scores.total?.ticket;
  const delegation = scores.total?.delegation;
  const checklistSubject = isOrgWideRole ? { kind: 'org' as const } : user?.departmentId ? { kind: 'department' as const, id: user.departmentId } : null;
  const scoresFailed = scores.isError && !scores.data;
  const scoresLoading = scores.isPending && !scores.data;
  const missedCount = checklist?.notDone ?? 0;
  const lateChecklists = checklist?.late ?? 0;

  const prevWin = scores.win ? { from: shiftDay(scores.win.from, -spanDays(scores.win.from, scores.win.to)), to: shiftDay(scores.win.from, -1) } : null;
  const prevScores = useOverviewScores(prevWin?.from, prevWin?.to, { enabled: !!prevWin });
  const prevChecklist = prevScores.total?.checklist;
  const prevTicket = prevScores.total?.ticket;
  const prevDelegation = prevScores.total?.delegation;
  const rateDelta = (now: number | null | undefined, nowCount: number | undefined, before: number | null | undefined, beforeCount: number | undefined) =>
    now == null || before == null || !nowCount || !beforeCount ? NO_TREND : rateTrend(now, before);
  const notDoneTrend = checklist && prevChecklist && checklist.due > 0 && prevChecklist.due > 0 ? countTrend(missedCount, prevChecklist.notDone) : NO_TREND;

  const overdueCount = overdue.data?.[0]?.overdueCount;

  const snapshotDay = scores.win ? shiftDay(scores.win.from, -1) : null;
  const snapshot = useQuery({
    queryKey: ['analytics', 'overdue-snapshot', snapshotDay],
    queryFn: () => reportApi.overdueSnapshot(snapshotDay as string),
    enabled: !!token && isOrgWideRole && !!snapshotDay,
    retry: handleQueryRetry,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const overdueTicketsTrend = overdueCount != null && snapshot.data?.tickets != null ? countTrend(overdueCount, snapshot.data.tickets) : NO_TREND;
  const overdueDelegationsTrend = overdueDelegationCount != null && snapshot.data?.delegations != null ? countTrend(overdueDelegationCount, snapshot.data.delegations) : NO_TREND;

  const onTimeWindow = useMemo(() => {
    if (windowFrom && windowTo) return { from: windowFrom, to: windowTo };
    return from && to ? { from, to } : null;
  }, [windowFrom, windowTo, from, to]);

  const isOnTime = drilldownKind === 'on-time';
  const drilldown = useQuery({
    queryKey: ['analytics', 'ticket-drilldown', drilldownKind, isOnTime ? onTimeWindow?.from : null, isOnTime ? onTimeWindow?.to : null],
    queryFn: () =>
      isOnTime
        ? ticketApi.getAll(1, DRILLDOWN_FETCH_LIMIT, 'CLOSED', undefined, undefined, onTimeWindow?.from, onTimeWindow?.to, 'closedAt', 'closed_on_time')
        : ticketApi.getAll(1, DRILLDOWN_FETCH_LIMIT, undefined, undefined, undefined, undefined, undefined, undefined, 'overdue_open'),
    enabled: !!token && drilldownKind != null && (!isOnTime || onTimeWindow != null),
    retry: handleQueryRetry,
  });
  const drilldownRows = useMemo(() => drilldown.data?.data.map(ticketRow) ?? [], [drilldown.data]);
  const drilldownTotal = drilldown.data?.meta?.total ?? drilldownRows.length;
  const drilldownMeta = drilldownKind ? DRILLDOWN_META[drilldownKind] : null;

  const failed = [overdue, overdueDelegations, scores].filter((q) => q.isError);
  const exportRows = (): TableRows => [
    ['Figure', 'Value', 'Covers'],
    ['Overdue tickets', overdue.isError ? null : overdueCount ?? 0, 'Open tickets past their deadline, right now'],
    ['Overdue delegations', overdueDelegations.isError ? null : overdueDelegationCount ?? 0, 'Delegations past their due date and not done, right now'],
    [CHECKLISTS_NOT_DONE, !checklist ? null : missedCount, `Runs that came due and were not finished, ${windowText}`],
    [`${TICKETS_ON_TIME} %`, exportPct(ticket?.onTimeOfFinishedPct), windowText],
    [`${CHECKLISTS_COMPLETION} %`, exportPct(checklist?.completion), windowText],
    [`${DELEGATIONS_COMPLETION} %`, exportPct(delegation?.completion), windowText],
  ];
  const anyPending = [overdue, overdueDelegations].some((q) => q.isPending) || scoresLoading;

  const notDoneHref = checklistSubject && dayFrom && dayTo ? checklistDrillHref(isOrgWideRole, checklistSubject, dayFrom, dayTo, 'notDone') : null;
  const rate = (value: number | null | undefined, count: number | undefined) => {
    const shown = count && value != null ? value : null;
    return { value: shown, format: formatPctFixed, tone: figureToneOf(shown), loading: scoresLoading, failed: scoresFailed };
  };
  const figures: StripFigure[] = [
    {
      key: 'tickets',
      label: 'Overdue tickets',
      value: overdue.data ? overdueCount ?? 0 : null,
      tone: overTone(overdueCount),
      change: <DeltaBadge delta={trendDelta(overdueTicketsTrend)} lowerIsBetter />,
      caption: 'Open past their deadline, now',
      onClick: canOpenTickets ? () => setDrilldownKind('overdue') : undefined,
      loading: overdue.isPending,
      failed: overdue.isError && !overdue.data,
    },
    {
      key: 'delegations',
      label: 'Overdue delegations',
      value: overdueDelegations.data ? overdueDelegationCount ?? 0 : null,
      tone: overTone(overdueDelegationCount),
      change: <DeltaBadge delta={trendDelta(overdueDelegationsTrend)} lowerIsBetter />,
      caption: 'Past their due date, now',
      to: canOpen(overdueDelegationsHref()) ? overdueDelegationsHref() : undefined,
      loading: overdueDelegations.isPending,
      failed: overdueDelegations.isError && !overdueDelegations.data,
    },
    {
      key: 'notDone',
      label: CHECKLISTS_NOT_DONE,
      short: 'Not done',
      value: checklist ? missedCount : null,
      tone: overTone(checklist && missedCount),
      change: <DeltaBadge delta={trendDelta(notDoneTrend)} lowerIsBetter />,
      caption: lateChecklists > 0 ? `Plus ${lateChecklists} finished late` : 'Came due and not finished',
      to: notDoneHref && canOpen(notDoneHref) ? notDoneHref : undefined,
      loading: scoresLoading,
      failed: scoresFailed,
    },
    {
      key: 'onTime',
      label: TICKETS_ON_TIME,
      ...rate(ticket?.onTimeOfFinishedPct, ticket?.done),
      change: <DeltaBadge delta={trendDelta(rateDelta(ticket?.onTimeOfFinishedPct, ticket?.done, prevTicket?.onTimeOfFinishedPct, prevTicket?.done))} />,
      hint: <HowCalculated figure="onTime" module="ticket" />,
      caption: ticket?.done === 0 ? 'None closed' : 'Closed by their deadline',
      onClick: canOpenTickets ? () => setDrilldownKind('on-time') : undefined,
    },
    {
      key: 'checklistsDone',
      label: 'Checklists done',
      ...rate(checklist?.completion, checklist?.due),
      change: <DeltaBadge delta={trendDelta(rateDelta(checklist?.completion, checklist?.due, prevChecklist?.completion, prevChecklist?.due))} />,
      hint: <HowCalculated figure="completion" module="checklist" />,
      caption: checklist?.due === 0 ? 'Nothing was due' : 'Finished out of those due',
      onClick: () => onViewSection('store-checklists'),
    },
    {
      key: 'delegationsDone',
      label: 'Delegations done',
      ...rate(delegation?.completion, delegation?.due),
      change: <DeltaBadge delta={trendDelta(rateDelta(delegation?.completion, delegation?.due, prevDelegation?.completion, prevDelegation?.due))} />,
      hint: <HowCalculated figure="completion" module="delegation" />,
      caption: delegation?.due === 0 ? 'Nothing was due' : 'Done out of those due',
      onClick: () => onViewSection('delegations'),
    },
  ];

  return (
    <section aria-label="At a glance" className="flex flex-col gap-3">
      <SectionExport
        disabled={anyPending}
        aria-label="Export the headline numbers"
        filename="overview-at-a-glance"
        sheetName="At a glance"
        title={exportTitle({ what: 'Overview, at a glance', from, to, period: from && to ? undefined : periodHeading(groupBy, from, to) })}
        getRows={exportRows}
      />

      {failed.length > 0 && (
        <InlineError message="Some of these numbers did not load." onRetry={() => failed.forEach((q) => void q.refetch())} />
      )}

      <FigureStrip label="At a glance" updating={scores.updating} figures={figures} />

      {drilldownMeta && (
        <DrilldownModal
          open
          onClose={() => setDrilldownKind(null)}
          title={drilldownMeta.title}
          icon={drilldownMeta.icon}
          rows={drilldownRows}
          isLoading={drilldown.isPending}
          cappedNote={
            drilldown.isError
              ? 'Could not load this list. Close it and try again.'
              : !drilldown.isPending && drilldownTotal > drilldownRows.length
                ? `Showing the newest ${drilldownRows.length} of ${drilldownTotal}`
                : undefined
          }
          viewAllHref={isOrgWideRole && canOpen('/admin/tickets') ? '/admin/tickets' : undefined}
          viewAllLabel="View all tickets"
        />
      )}
    </section>
  );
};

export const AnalyticsSummaryStrip = memo(AnalyticsSummaryStripBase);
