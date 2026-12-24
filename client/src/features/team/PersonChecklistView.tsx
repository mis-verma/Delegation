import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { ClipboardCheck } from 'lucide-react';
import { EmptyState, ExportMenu, InlineError, Skeleton, PANEL_CLASS } from '../../components';
import { CATEGORY_PREDICATES } from '../tasks/taskFilters';
import { rateToneClass } from '../checklist/checklistDisplay';
import { CategoryBarChart, type CategoryBar } from './CategoryBarChart';
import { exportWholePct, exportTitle, type TableRows } from '../../lib/exportTable';
import { formatWholePct, roundPct } from '../../lib/percent';
import type { ScoreReportRow } from '../../api/scores';
import { cn } from '../../lib/utils';
import type { ChecklistReportMetrics } from '../../api/checklistReports';
import type { Task } from '../../api/task';
import type { Ticket } from '../../api/ticket';
import { useTeamTaskChecklistTotals } from './useTeamChecklistReport';
import { selectPersonWork, type ReportState, type TeamPeriodRange } from './teamDisplay';

interface PersonChecklistViewProps {
  personName: string;
  departmentName: string;
  departmentId: string;
  personId: string;
  tasks: Task[];
  tickets: Ticket[];
  workLoading: boolean;
  scores: ScoreReportRow | undefined;
  periodLabel: string;
  periodPhrase: string;
  range: TeamPeriodRange;
  checklist: ChecklistReportMetrics | undefined;
  reportState: ReportState;
  isRefreshing: boolean;
  onRetryReport: () => void;
}

/** One panel split by hairlines: the gap shows the border colour between cells, so every cell is the same height. */
const STAT_GRID_CLASS = 'grid gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60';
const STAT_CELL_CLASS = 'flex min-w-0 flex-col gap-1 bg-surface p-4';

interface BigStatProps {
  label: string;
  value: string | null;
  valueClassName?: string;
  detail: string;
  hint?: string;
}

const BigStat = ({ label, value, valueClassName, detail, hint }: BigStatProps) => (
  <div className={STAT_CELL_CLASS}>
    <span className="t-meta font-display font-semibold text-text-muted">{label}</span>
    {value === null ? (
      <span className="t-card font-display font-semibold text-text-light">None</span>
    ) : (
      <span className={cn('t-stat font-display font-bold tabular-nums', valueClassName ?? 'text-text')}>{value}</span>
    )}
    <span className="t-meta font-display font-medium text-text-secondary">{detail}</span>
    {hint && <span className="t-meta font-display text-text-muted max-sm:hidden">{hint}</span>}
  </div>
);

const pctText = (pct: number | null) => (pct === null ? null : formatWholePct(pct));

export const PersonChecklistView = ({
  personName,
  departmentName,
  departmentId,
  personId,
  tasks,
  tickets,
  workLoading,
  scores,
  periodLabel,
  periodPhrase,
  range,
  checklist,
  reportState,
  isRefreshing,
  onRetryReport,
}: PersonChecklistViewProps) => {
  const navigate = useNavigate();
  const phrase = periodPhrase;
  const taskTotals = useTeamTaskChecklistTotals(range, departmentId, personId);

  const { tasks: periodTasks, tickets: periodTickets } = useMemo(
    () => selectPersonWork(tasks, tickets, personId, departmentId, range),
    [tasks, tickets, personId, departmentId, range],
  );

  const goToTasks = (category: 'task' | 'issue' | 'delegation') =>
    navigate(`/tasks?assigneeIds=${personId}&category=${category}`, { viewTransition: true });
  const goToTickets = () => navigate(`/tickets?assigneeIds=${personId}`, { viewTransition: true });

  const countDoneTotal = (list: Task[]) => ({ done: list.filter((t) => t.status === 'done').length, total: list.length });
  const taskStats = countDoneTotal(periodTasks.filter(CATEGORY_PREDICATES.task));
  const issueStats = countDoneTotal(periodTasks.filter(CATEGORY_PREDICATES.issue));
  const delegationStats = countDoneTotal(periodTasks.filter(CATEGORY_PREDICATES.delegation));
  const ticketStats = { done: periodTickets.filter((t) => t.status === 'CLOSED').length, total: periodTickets.length };

  const workDue = (scores?.ticket.due ?? 0) + (scores?.delegation.due ?? 0);
  const workDone = (scores?.ticket.closed ?? 0) + (scores?.delegation.done ?? 0);
  const workRate = workDue > 0 ? roundPct((workDone / workDue) * 100) : null;

  const photo = taskTotals.data;
  const todoStats = { done: photo?.doneItems ?? 0, total: photo?.totalItems ?? 0 };

  const buildExportRows = (): TableRows => [
    ['Store checklists', 'Value'],
    ['Checklists due', checklistDue],
    ['Completed', checklist?.completed ?? 0],
    ['Completion % (completed of due)', exportWholePct(checklist?.completionPct)],
    ['Completed on time', checklist?.onTime ?? 0],
    ['Met deadline % (on time of due)', exportWholePct(checklist?.metDeadlinePct)],
    ['On time % (of finished)', exportWholePct(onTimeOfFinished)],
    ['Missed', checklist?.missed ?? 0],
    ['Still open (not counted yet)', checklist?.open ?? 0],
    ['Sent back', checklist?.sentBack ?? 0],
    ['Answers checked', checklist?.answersChecked ?? 0],
    ['Compliance % (checked answers that were right)', checklist && checklist.answersChecked > 0 ? exportWholePct(checklist.compliancePct) : null],
    [],
    ['Tickets and delegations due in this period', 'Value'],
    ['Due', workDue],
    ['Done', workDone],
    ['Completion % (done of due)', exportWholePct(workRate)],
    ['Photo proof % (delegation checklist items with their photos)', exportWholePct(photo?.photoRate)],
    [],
    ['Created in this period', 'Done', 'Created'],
    ['Direct Task', taskStats.done, taskStats.total],
    ['Issue', issueStats.done, issueStats.total],
    ['Delegation', delegationStats.done, delegationStats.total],
    ['Ticket', ticketStats.done, ticketStats.total],
    ['Todo Task (checklist items)', todoStats.done, todoStats.total],
  ];

  const bars: CategoryBar[] = [
    { key: 'task', label: 'Direct Task', onClick: () => goToTasks('task'), ...taskStats },
    { key: 'issue', label: 'Issue', onClick: () => goToTasks('issue'), ...issueStats },
    { key: 'delegation', label: 'Delegation', onClick: () => goToTasks('delegation'), ...delegationStats },
    { key: 'ticket', label: 'Ticket', onClick: goToTickets, ...ticketStats },
    { key: 'todo', label: 'Todo Task', onClick: () => navigate(`/tasks?assigneeIds=${personId}`, { viewTransition: true }), ...todoStats },
  ];

  const workEmpty = !workLoading && !taskTotals.isPending && !taskTotals.isError
    && workDue === 0 && photo?.photoRate == null && bars.every((bar) => bar.total === 0);

  const m = checklist;
  const checklistDue = m ? m.due ?? m.assigned : 0;
  const onTimeOfFinished = m ? m.onTimeOfFinishedPct ?? m.onTimePct : null;

  return (
    <div className={cn(PANEL_CLASS, 'p-4 sm:p-6 flex flex-col gap-6')} aria-busy={isRefreshing}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h2 className="t-section font-display font-bold text-text tracking-tight">Full report</h2>
          <p className="t-meta font-display font-medium text-text-muted max-sm:hidden">Checklists, tickets and delegations, {phrase}</p>
        </div>

        <ExportMenu
          aria-label="Export this person's numbers"
          disabled={reportState === 'loading'}
          filename={`${personName.toLowerCase().replace(/\s+/g, '-')}-team-overview`}
          sheetName="Team Overview"
          title={exportTitle({ what: `Team overview, ${personName}`, from: range.from, to: range.to, period: periodLabel, filters: { Department: departmentName } })}
          getRows={() => ({ rows: buildExportRows(), count: 11 + 4 + 5 })}
        />
      </div>

      <section aria-labelledby="team-store-checklists" className="flex flex-col gap-3">
        <h3 id="team-store-checklists" className="t-section font-display font-bold text-text">Store checklists</h3>

        {reportState === 'loading' ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
        ) : reportState === 'error' ? (
          <InlineError message="Could not load this person's store checklist numbers." onRetry={onRetryReport} />
        ) : !m || m.assigned === 0 ? (
          <EmptyState icon={ClipboardCheck} size="compact" title="No store checklists were assigned in this period" />
        ) : (
          <>
            <div className={cn(STAT_GRID_CLASS, 'grid-cols-2 lg:grid-cols-4')}>
              <BigStat
                label="Completion"
                value={pctText(m.completionPct)}
                valueClassName={m.completionPct === null ? undefined : rateToneClass(m.completionPct)}
                detail={checklistDue > 0 ? `${m.completed} of ${checklistDue} due were filled` : 'Nothing was due yet'}
              />
              <BigStat
                label="On time"
                value={pctText(m.metDeadlinePct ?? null)}
                valueClassName={m.metDeadlinePct == null ? undefined : rateToneClass(m.metDeadlinePct)}
                detail={checklistDue > 0 ? `${m.onTime} of ${checklistDue} due were filled on time` : 'Nothing was due yet'}
                hint={onTimeOfFinished !== null && m.completed < checklistDue ? `${formatWholePct(onTimeOfFinished)} of the ones filled were on time` : undefined}
              />
              <BigStat
                label="Compliance"
                value={m.answersChecked > 0 ? pctText(m.compliancePct) : null}
                valueClassName={m.compliancePct === null ? undefined : rateToneClass(m.compliancePct)}
                detail={m.answersChecked > 0 ? `${m.answersChecked} answers checked` : 'No scored answers'}
              />
              <BigStat
                label="Sent back"
                value={String(m.sentBack)}
                valueClassName={m.sentBack > 0 ? 'text-warning' : undefined}
                detail={`of ${m.assigned} ${m.assigned === 1 ? 'checklist' : 'checklists'}`}
              />
            </div>
            {!!m.open && (
              <p className="t-meta font-display font-medium text-text-secondary">
                {m.open} {m.open === 1 ? 'checklist is' : 'checklists are'} still open and not in these percentages yet.
              </p>
            )}
            {m.missed > 0 && (
              <p className="t-meta font-display font-medium text-danger">
                {m.missed} {m.missed === 1 ? 'checklist was' : 'checklists were'} missed: past the cutoff and not finished.
              </p>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="team-delegations" className="flex flex-col gap-3">
        <h3 id="team-delegations" className="t-section font-display font-bold text-text">Tickets and delegations</h3>

        {workEmpty ? (
          <p className="t-meta font-display font-medium text-text-muted">No tickets, delegations or issues {phrase}.</p>
        ) : (
          <>
            <div className={cn(STAT_GRID_CLASS, 'grid-cols-1 sm:grid-cols-2')}>
              <BigStat
                label="Completion"
                value={pctText(workRate)}
                valueClassName={workRate === null ? undefined : rateToneClass(workRate)}
                detail={workRate === null ? `None were due ${phrase}` : `${workDone} of ${workDue} due were done`}
                hint="Waiting for approval is not done yet"
              />
              <div className={STAT_CELL_CLASS}>
                <span className="t-meta font-display font-semibold text-text-muted">Photo proof</span>
                {taskTotals.isPending ? (
                  <Skeleton className="h-7 w-16" />
                ) : photo?.photoRate == null ? (
                  <span className="t-card font-display font-semibold text-text-light">None</span>
                ) : (
                  <span className={cn('t-stat font-display font-bold tabular-nums', rateToneClass(photo.photoRate))}>{formatWholePct(photo.photoRate)}</span>
                )}
                <span className="t-meta font-display font-medium text-text-secondary">
                  {taskTotals.isError
                    ? "Photo numbers didn't load"
                    : photo?.photoRate == null
                      ? 'No delegation steps asked for a photo'
                      : `${photo.photoOk} of ${photo.photoItems} delegation steps had their photos`}
                </span>
              </div>
            </div>

            <p className="t-meta font-display text-text-muted max-sm:hidden">Bars count what was created {phrase}, so they can differ from Completion, which counts what came due.</p>
            {workLoading ? <Skeleton className="h-40 rounded-xl" /> : <CategoryBarChart bars={bars} />}
          </>
        )}
      </section>
    </div>
  );
};
