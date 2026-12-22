import { SectionExport } from './ExportRegistry';
import { memo, useId, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowUpRight, ClipboardCheck, ClipboardX, Hourglass, ListChecks, ShieldCheck, type LucideIcon } from 'lucide-react';
import { StatCard, type Trend } from '../../dashboard';
import { tintTile } from '../../dashboard/tintTile';
import { IconChip } from '../../../components';
import { DrilldownModal, type DrilldownRow } from '../../dashboard/DrilldownModal';
import { InlineError, PANEL_CLASS, Skeleton } from '../../../components';
import { exportPct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { useAuth } from '../../../context/AuthContext';
import { ticketApi } from '../../../api/ticket';
import { reportApi } from '../../../api/reports';
import { checklistDrillHref, overdueDelegationsHref } from '../../dashboard/scoreDrill';
import { HowCalculated } from '../../scores/HowCalculated';
import { SectionHeader } from '../../scores/SectionHeader';
import { MODULE_LABEL, SCORE_LABEL } from '../../../lib/scoreLabels';
import { useOverviewScores } from './useOverviewScores';
import { UpdatingNote } from './UpdatingNote';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { useTicketOwnerStatsQuery, useTaskOwnerStatsQuery } from './useAnalyticsQueries';
import { countTone, countTrend, formatPercent, NO_TREND, pctTone, periodHeading, rateTrend, shiftDay, spanDays, statCaption, TREND_ICON, VERDICT_FILL, verdictOf, type Sign, type ValueTone } from './analyticsDisplay';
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
  links?: ReactNode;
}

export interface StatTileProps {
  label: string;
  value: number | string;
  caption?: string;
  trend?: Trend;
  lowerIsBetter?: boolean;
  icon?: LucideIcon;
  iconTint?: string;
  iconBgTint?: string;
  isLoading?: boolean;
  onClick?: () => void;
  labelAdornment?: ReactNode;
  valueTone?: ValueTone;
}

const VALUE_TONE: Record<ValueTone, string> = { success: 'text-success', warning: 'text-gold-deep dark:text-gold', danger: 'text-danger' };

const NO_DATA_VALUE = 'No data';
const LOADING_VALUE = 'Loading';
const UNAVAILABLE_VALUE = 'Unavailable';
const PLACEHOLDERS = new Set<number | string>([NO_DATA_VALUE, LOADING_VALUE, UNAVAILABLE_VALUE, '—']);

const liveValue = (state: { failed: boolean; loading: boolean }, value: number | string) => {
  if (state.failed) return UNAVAILABLE_VALUE;
  return state.loading ? LOADING_VALUE : value;
};

const MOBILE_TILE_BASE = `${PANEL_CLASS} relative flex h-full flex-col gap-1 p-3 text-left min-w-0`;
const MOBILE_TILE_INTERACTIVE =
  'cursor-pointer transition-colors duration-150 motion-reduce:transition-none hover:border-border-hover outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50';

const MobileStatTile = ({ icon: Icon, iconTint, label, value, caption, trend, lowerIsBetter = false, isLoading, onClick, labelAdornment, valueTone }: StatTileProps) => {
  const hasTrend = trend != null && trend.label !== '—';
  const sign: Sign = hasTrend && Number.parseFloat(trend.label) !== 0 ? trend.direction : 'flat';
  const isPlaceholder = PLACEHOLDERS.has(value);
  const valueClass = [isPlaceholder && 't-card text-text-muted', valueTone && `t-stat ${VALUE_TONE[valueTone]}`, 't-stat text-text'].find(Boolean);
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
      <span className="flex items-start gap-1.5">
        <span className="t-meta font-display font-semibold text-text-muted leading-snug break-words">{label}</span>
        {labelAdornment && (
          <span className="inline-flex shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            {labelAdornment}
          </span>
        )}
      </span>
      {Icon && (
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-xl text-white ${tintTile(iconTint)}`} aria-hidden="true">
          <Icon className="size-4" strokeWidth={2.25} />
        </span>
      )}
      </span>
      {isLoading ? (
        <Skeleton className="h-7 w-14 rounded-md" />
      ) : (
        <span
          className={`${valueClass} font-display font-bold leading-none tabular-nums`}
        >
          {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
        </span>
      )}
      {hasTrend && (
        <IconChip
          className="w-fit"
          icon={TREND_ICON[sign]}
          tone={VERDICT_FILL[verdictOf(sign, lowerIsBetter)]}
          label={trend.label}
          labelClassName="tabular-nums"
        />
      )}
      {caption && <span className={`t-meta font-display text-text-muted leading-snug line-clamp-2 ${onClick ? "pr-5" : ""}`}>{caption}</span>}
      {onClick && <ArrowUpRight className="absolute bottom-2.5 right-2.5 size-4 text-primary-600 opacity-70 dark:text-primary-400" aria-hidden="true" />}
    </>
  );

  if (onClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className={`${MOBILE_TILE_BASE} ${MOBILE_TILE_INTERACTIVE} sm:hidden`}
      >
        {body}
      </div>
    );
  }
  return <div className={`${MOBILE_TILE_BASE} sm:hidden`}>{body}</div>;
};

export const StatTile = memo((props: StatTileProps) => (
  <>
    <MobileStatTile {...props} />
    <div className="hidden sm:flex *:flex-1">
      <StatCard {...props} modern />
    </div>
  </>
));
StatTile.displayName = 'StatTile';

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

const AnalyticsSummaryStripBase = ({ groupBy, from, to, onViewSection, isOrgWideRole, windowFrom, windowTo, links }: AnalyticsSummaryStripProps) => {
  const headingId = useId();
  const navigate = useNavigate();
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

  const percentValue = (value: number | null | undefined, count: number | undefined) => {
    if (scoresFailed) return UNAVAILABLE_VALUE;
    if (scoresLoading || !scores.total) return LOADING_VALUE;
    return !count || value == null ? NO_DATA_VALUE : formatPercent(value);
  };
  const percentCaption = (value: number | null | undefined, count: number | undefined, noDataText: string, okText: string) =>
    scoresLoading || scoresFailed || !count || value == null
      ? statCaption({ isPending: scoresLoading, isError: scoresFailed, hasData: !!count && value != null, noDataText })
      : okText;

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

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <SectionHeader
        id={headingId}
        title="At a glance"
        description="Arrows compare with the previous period of the same length."
        actions={
          <>
            <UpdatingNote show={scores.updating} />
            {links}
            <SectionExport
              disabled={anyPending}
              aria-label="Export the headline numbers"
              filename="overview-at-a-glance"
              sheetName="At a glance"
              title={exportTitle({ what: 'Overview, at a glance', from, to, period: from && to ? undefined : periodHeading(groupBy, from, to) })}
              getRows={exportRows}
            />
          </>
        }
      />

      {failed.length > 0 && (
        <InlineError message="Some of these numbers did not load." onRetry={() => failed.forEach((q) => void q.refetch())} />
      )}

      <div className="@container">
        <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-3">
          <StatTile
            icon={AlertTriangle}
            iconTint="text-warning"
            label="Overdue tickets"
            value={liveValue({ failed: overdue.isError, loading: overdue.isPending }, overdueCount ?? 0)}
            isLoading={overdue.isPending}
            caption={overdue.isPending || overdue.isError ? statCaption({ isPending: overdue.isPending, isError: overdue.isError, hasData: false, noDataText: '' }) : 'Right now: open tickets past their deadline'}
            trend={overdueTicketsTrend}
            lowerIsBetter
            valueTone={overdue.isPending || overdue.isError ? undefined : countTone(overdueCount ?? 0)}
            onClick={canOpenTickets ? () => setDrilldownKind('overdue') : undefined}
          />
          <StatTile
            icon={Hourglass}
            iconTint="text-warning"
            label="Overdue delegations"
            value={liveValue({ failed: overdueDelegations.isError, loading: overdueDelegations.isPending }, overdueDelegationCount ?? 0)}
            isLoading={overdueDelegations.isPending}
            caption={overdueDelegations.isPending || overdueDelegations.isError ? statCaption({ isPending: overdueDelegations.isPending, isError: overdueDelegations.isError, hasData: false, noDataText: '' }) : 'Right now: past their due date, not done'}
            trend={overdueDelegationsTrend}
            lowerIsBetter
            valueTone={overdueDelegations.isPending || overdueDelegations.isError ? undefined : countTone(overdueDelegationCount ?? 0)}
            onClick={canOpen(overdueDelegationsHref()) ? () => navigate(overdueDelegationsHref()) : undefined}
          />
          {checklistSubject && (
            <StatTile
              icon={ClipboardX}
              iconTint="text-warning"
              label={CHECKLISTS_NOT_DONE}
              value={liveValue({ failed: scoresFailed, loading: !checklist }, missedCount)}
              isLoading={scoresLoading}
              caption={scoresLoading || scoresFailed ? statCaption({ isPending: scoresLoading, isError: scoresFailed, hasData: false, noDataText: '' }) : lateChecklists > 0 ? `Not finished, plus ${lateChecklists} finished late` : 'Came due and not finished'}
              trend={notDoneTrend}
              lowerIsBetter
              valueTone={scoresLoading || scoresFailed || !checklist ? undefined : countTone(missedCount)}
              onClick={dayFrom && dayTo && canOpen(checklistDrillHref(isOrgWideRole, checklistSubject, dayFrom, dayTo, 'notDone'))
                ? () => navigate(checklistDrillHref(isOrgWideRole, checklistSubject, dayFrom, dayTo, 'notDone'))
                : undefined}
            />
          )}
          <StatTile
            icon={ShieldCheck}
            iconTint="text-success"
            label={TICKETS_ON_TIME}
            labelAdornment={<HowCalculated figure="onTime" module="ticket" />}
            value={percentValue(ticket?.onTimeOfFinishedPct, ticket?.done)}
            isLoading={scoresLoading}
            trend={rateDelta(ticket?.onTimeOfFinishedPct, ticket?.done, prevTicket?.onTimeOfFinishedPct, prevTicket?.done)}
            caption={percentCaption(ticket?.onTimeOfFinishedPct, ticket?.done, 'No closed tickets with a deadline', 'Closed by their deadline')}
            valueTone={ticket?.done ? pctTone(ticket.onTimeOfFinishedPct) : undefined}
            onClick={canOpenTickets ? () => setDrilldownKind('on-time') : undefined}
          />
          <StatTile
            icon={ClipboardCheck}
            iconTint="text-primary-600 dark:text-primary-400"
            label={CHECKLISTS_COMPLETION}
            labelAdornment={<HowCalculated figure="completion" module="checklist" />}
            value={percentValue(checklist?.completion, checklist?.due)}
            isLoading={scoresLoading}
            trend={rateDelta(checklist?.completion, checklist?.due, prevChecklist?.completion, prevChecklist?.due)}
            caption={percentCaption(checklist?.completion, checklist?.due, 'No checklists were due', 'Finished out of those due')}
            valueTone={checklist?.due ? pctTone(checklist.completion) : undefined}
            onClick={() => onViewSection('store-checklists')}
          />
          <StatTile
            icon={ListChecks}
            iconTint="text-primary-600 dark:text-primary-400"
            label={DELEGATIONS_COMPLETION}
            labelAdornment={<HowCalculated figure="completion" module="delegation" />}
            value={percentValue(delegation?.completion, delegation?.due)}
            isLoading={scoresLoading}
            trend={rateDelta(delegation?.completion, delegation?.due, prevDelegation?.completion, prevDelegation?.due)}
            caption={percentCaption(delegation?.completion, delegation?.due, 'No delegations were due', 'Done out of those due')}
            valueTone={delegation?.due ? pctTone(delegation.completion) : undefined}
            onClick={() => onViewSection('delegations')}
          />
        </div>
      </div>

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
