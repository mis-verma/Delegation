import { useCallback, useMemo, useState } from 'react';
import { Check, Loader2, CheckCircle2, SearchX, ChevronRight, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, InlineError, Skeleton, useConfirm } from '../../components';
import { WORK_CARD_CLASS, WORK_CARD_TITLE_CLASS, WORK_META_CLASS, WORK_NUMBER_CLASS, WorkPill, workNumber } from '../../components/workCard';
import { cn } from '@/lib/utils';
import { approveTaskRun, approveTicketRun, rejectTaskRun, rejectTicketRun, type ChecklistCorrection } from './decisionRequests';
import type { DecisionRequest } from './useDeferredDecisions';
import type { DecisionTarget } from './useRefreshAfterDecision';
import { runPaced } from './pacedRun';
import { TicketRow, TaskRow } from './TicketTaskRows';
import { UNASSIGNED, formatWaiting, type QueueTab } from './verificationModel';
import { ROW_GRID, type RowLayout } from './rowGrid';
import { SectionTitle as SectionHeading } from './SectionTitle';
import { summarize, taskWaitingSince, ticketWaitingSince } from './sectionStats';
import type { Ticket } from '../../api/ticket';
import type { Task } from '../../api/task';

interface DepartmentGroup {
  id: string;
  name: string;
  tickets: Ticket[];
  tasks: Task[];
}

const DepartmentGroupCard = ({ group, index, now, onOpen }: { group: DepartmentGroup; index: number; now: number; onOpen: (id: string) => void }) => {
  const stats = summarize([...group.tickets.map(ticketWaitingSince), ...group.tasks.map(taskWaitingSince)], now);
  const meta = [group.id === UNASSIGNED ? 'No department set' : null, stats.oldest !== null ? `Oldest ${formatWaiting(stats.oldest, now)}` : null].filter(Boolean).join(' • ');
  return (
    <button
      type="button"
      onClick={() => onOpen(group.id)}
      className={cn(WORK_CARD_CLASS, 'text-left', stats.late > 0 && 'border-danger/40')}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className={WORK_NUMBER_CLASS}>{workNumber(index)}</span>
        <span className="ml-auto flex shrink-0">
          {stats.late > 0 ? <WorkPill label={`${stats.late} over 24h`} tone="urgent" /> : <WorkPill label="None late" tone="success" />}
        </span>
      </span>
      <span className={WORK_CARD_TITLE_CLASS}>{group.name}</span>
      {meta && <span className={WORK_META_CLASS}>{meta}</span>}
      <span className="flex flex-wrap items-center gap-2">
        {group.tickets.length > 0 && <WorkPill label={`${group.tickets.length} ${group.tickets.length === 1 ? 'ticket' : 'tickets'}`} tone="active" />}
        {group.tasks.length > 0 && <WorkPill label={`${group.tasks.length} ${group.tasks.length === 1 ? 'delegation' : 'delegations'}`} tone="review" />}
        <ChevronRight size={16} aria-hidden className="ml-auto shrink-0 text-text-light" />
      </span>
    </button>
  );
};

const RowSkeleton = () => (
  <div className="flex flex-col gap-2 p-2.5 sm:p-3.5 rounded-xl border border-border/60 bg-surface" aria-hidden>
    <div className="flex items-start justify-between gap-3">
      <div className="flex flex-col gap-1.5 flex-1 min-w-0">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="h-3 w-12" />
    </div>
    <div className="flex gap-1.5">
      <Skeleton className="h-6 w-20 rounded-full" />
      <Skeleton className="h-6 w-24 rounded-full" />
    </div>
    <div className="flex justify-end gap-2">
      <Skeleton className="h-11 w-28 rounded-lg" />
      <Skeleton className="h-11 w-24 rounded-lg" />
    </div>
  </div>
);

const SectionTitle = ({ title, count }: { title: string; count?: number }) => (
  <div className="flex items-center gap-2">
    <h2 className="t-section font-display font-bold text-text">{title}</h2>
    {count != null && count > 0 && (
      <span className="px-2 py-0.5 rounded-full bg-border/50 t-meta font-display font-medium text-text-muted tabular-nums">{count}</span>
    )}
  </div>
);

interface TicketTaskQueueProps {
  tab: QueueTab;
  tickets: Ticket[];
  tasks: Task[];
  isPending: boolean;
  departmentId: string | null;
  departmentNameOf: (id: string | null) => string;
  filtersActive: boolean;
  /** The page shows one empty state for every list, so this list stays quiet when empty. */
  hideEmpty?: boolean;
  failed: { tickets: boolean; tasks: boolean };
  onRetry: () => void;
  onShowAll: () => void;
  onOpenDepartment: (id: string) => void;
  onClearDepartment: () => void;
  onClearFilters: () => void;
  now: number;
  personNameById: ReadonlyMap<string, string>;
  decisions: {
    heldIds: ReadonlySet<string>;
    schedule: (request: DecisionRequest) => void;
    hold: (ids: string[]) => void;
    release: (ids: string[]) => void;
  };
  refresh: (target?: DecisionTarget | DecisionTarget[]) => Promise<unknown>;
  layout: RowLayout;
}

export const TicketTaskQueue = ({
  tab, tickets: allTickets, tasks: allTasks, isPending, departmentId, departmentNameOf, filtersActive, hideEmpty = false, failed, onRetry, onShowAll, onOpenDepartment, onClearDepartment, onClearFilters,
  now, personNameById, decisions, refresh, layout,
}: TicketTaskQueueProps) => {
  const compact = layout === 'list';
  const confirm = useConfirm();
  const { heldIds, schedule, hold, release } = decisions;
  const tickets = useMemo(() => allTickets.filter((t) => !heldIds.has(t.id)), [allTickets, heldIds]);
  const tasks = useMemo(() => allTasks.filter((t) => !heldIds.has(t.id)), [allTasks, heldIds]);

  const showTickets = tab === 'all' || tab === 'tickets';
  const showTasks = tab === 'all' || tab === 'delegations';

  const groups = useMemo<DepartmentGroup[]>(() => {
    const byId = new Map<string, DepartmentGroup>();
    const bucket = (deptId: string | null) => {
      const key = deptId ?? UNASSIGNED;
      let group = byId.get(key);
      if (!group) {
        group = { id: key, name: departmentNameOf(deptId), tickets: [], tasks: [] };
        byId.set(key, group);
      }
      return group;
    };
    if (showTickets) for (const t of tickets) bucket(t.departmentId).tickets.push(t);
    if (showTasks) for (const t of tasks) bucket(t.departmentId).tasks.push(t);
    return [...byId.values()].sort((a, b) => a.id === UNASSIGNED ? 1 : b.id === UNASSIGNED ? -1 : a.name.localeCompare(b.name));
  }, [tickets, tasks, showTickets, showTasks, departmentNameOf]);

  const group = groups.find((g) => g.id === departmentId);

  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [bulkApproving, setBulkApproving] = useState(false);
  const selectionKey = `${departmentId}:${tab}`;
  const [prevKey, setPrevKey] = useState(selectionKey);
  if (selectionKey !== prevKey) {
    setPrevKey(selectionKey);
    setSelectedIds(new Set());
  }

  const visibleTickets = useMemo(() => (group && showTickets ? group.tickets : []), [group, showTickets]);
  const visibleTasks = useMemo(() => (group && showTasks ? group.tasks : []), [group, showTasks]);
  const selectableIds = useMemo(() => [...visibleTickets, ...visibleTasks].map((i) => i.id), [visibleTickets, visibleTasks]);
  const ticketStats = useMemo(() => summarize(visibleTickets.map(ticketWaitingSince), now), [visibleTickets, now]);
  const taskStats = useMemo(() => summarize(visibleTasks.map(taskWaitingSince), now), [visibleTasks, now]);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.has(id));

  const toggleSelect = useCallback((id: string) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);
  const selectedCount = selectableIds.filter((id) => selectedIds.has(id)).length;
  const toggleSelectAll = () => setSelectedIds(allSelected ? new Set() : new Set(selectableIds));

  const approveItem = useCallback((kind: 'ticket' | 'task') => (id: string, title: string) => {
    schedule({ id, kind, verb: 'Approved', label: title, run: kind === 'ticket' ? approveTicketRun(id) : approveTaskRun(id) });
  }, [schedule]);
  const sendBackItem = useCallback((kind: 'ticket' | 'task') => (id: string, title: string, note: string, correction?: ChecklistCorrection) => {
    schedule({ id, kind, verb: 'Sent back', label: title, run: kind === 'ticket' ? rejectTicketRun(id, note, correction) : rejectTaskRun(id, note, correction) });
  }, [schedule]);
  const approveTicket = useMemo(() => approveItem('ticket'), [approveItem]);
  const approveTask = useMemo(() => approveItem('task'), [approveItem]);
  const sendBackTicket = useMemo(() => sendBackItem('ticket'), [sendBackItem]);
  const sendBackTask = useMemo(() => sendBackItem('task'), [sendBackItem]);

  const bulkApprove = async () => {
    if (!group || selectedCount === 0) return;
    const ticketIds = group.tickets.filter((t) => selectedIds.has(t.id)).map((t) => t.id);
    const taskIds = group.tasks.filter((t) => selectedIds.has(t.id)).map((t) => t.id);
    const total = ticketIds.length + taskIds.length;
    const ok = await confirm({
      title: `Approve ${total} ${total === 1 ? 'item' : 'items'}?`,
      description: 'They are approved right away, without opening each one. Anything you want to look at first, leave unticked.',
      confirmLabel: `Approve ${total}`,
    });
    if (!ok) return;
    setBulkApproving(true);
    const items = [...ticketIds.map((id) => ({ id, kind: 'ticket' as const })), ...taskIds.map((id) => ({ id, kind: 'task' as const }))];
    const ids = items.map((i) => i.id);
    hold(ids);
    const { ok: saved, failed } = await runPaced(items, (item) => (item.kind === 'ticket' ? approveTicketRun(item.id) : approveTaskRun(item.id))({ keepalive: false }));
    try { await refresh(saved); } catch { }
    release(ids);
    setBulkApproving(false);
    setSelectedIds(new Set());
    if (failed.length === 0) toast.success(`Approved ${saved.length} item${saved.length === 1 ? '' : 's'}`);
    else toast.error(`Approved ${saved.length} of ${items.length}. ${failed.length} failed, try those one by one.`);
  };

  const ticketsFailed = showTickets && failed.tickets;
  const tasksFailed = showTasks && failed.tasks;
  const loadError = ticketsFailed || tasksFailed ? (
    <InlineError
      message={`We couldn't load the ${ticketsFailed && tasksFailed ? 'tickets and delegations' : ticketsFailed ? 'tickets' : 'delegations'} waiting for review. Check your connection and try again.`}
      onRetry={onRetry}
    />
  ) : null;
  const caughtUpLabel = tab === 'tickets' ? 'tickets' : tab === 'delegations' ? 'delegations' : 'tickets or delegations';

  // On the All tab the checklists are usually still showing, so the ticket side is a small inline note, not a big card.
  const emptyState = loadError || hideEmpty ? null : tab === 'all' ? (
    <EmptyState
      size="compact"
      icon={filtersActive ? SearchX : CheckCircle2}
      tone={filtersActive ? undefined : 'success'}
      title={filtersActive ? 'No tickets or delegations match these filters' : 'No tickets or delegations waiting'}
    />
  ) : filtersActive ? (
    <EmptyState
      icon={SearchX}
      title="Nothing matches these filters"
      description="Try a wider age, another store or person, or clear the search."
      action={{ label: 'Clear filters', onClick: onClearFilters }}
    />
  ) : (
    <EmptyState
      icon={CheckCircle2}
      tone="success"
      title="All caught up"
      description={`No ${caughtUpLabel} waiting for verification. New hand-ins show up here on their own.`}
      action={{ label: 'Show everything waiting', onClick: onShowAll, icon: Inbox }}
    />
  );

  if (isPending) {
    return departmentId ? (
      <div className={ROW_GRID[layout]} aria-busy="true">
        <RowSkeleton />
        <RowSkeleton />
        <RowSkeleton />
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3" aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)}
      </div>
    );
  }

  if (!departmentId) {
    return (
      <>
        {loadError}
        {groups.length === 0 ? emptyState : (
          <section className="flex flex-col gap-3" aria-label="Tickets and delegations by department">
            <SectionTitle title="Tickets and delegations by department" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {groups.map((g, index) => <DepartmentGroupCard key={g.id} group={g} index={index} now={now} onOpen={onOpenDepartment} />)}
            </div>
          </section>
        )}
      </>
    );
  }

  if (!group) {
    return (
      <div className="flex flex-col gap-3">
        {loadError}
        {emptyState}
        <Button variant="secondary" size="sm" className="self-center" onClick={onClearDepartment}>Back to all departments</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {loadError}
      {selectableIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={toggleSelectAll}>{allSelected ? 'Clear selection' : 'Select all'}</Button>
          <Button
            size="sm"
            className="bg-success-strong text-white hover:bg-success-strong/90 hover:text-white"
            disabled={selectedCount === 0 || bulkApproving}
            onClick={bulkApprove}
          >
            {bulkApproving ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Check size={14} aria-hidden />}
            Approve {selectedCount > 0 ? `${selectedCount} selected` : 'selected'}
          </Button>
        </div>
      )}

      {showTickets && (
        <section className="flex flex-col gap-3" aria-label="Tickets">
          <SectionHeading section="tickets" stats={ticketStats} now={now} />
          <div className={ROW_GRID[layout]}>
            {visibleTickets.length === 0 && !ticketsFailed && <div className="col-span-full"><EmptyState size="compact" icon={CheckCircle2} tone="success" title="No tickets waiting here" /></div>}
            {visibleTickets.map((t, index) => (
              <TicketRow
                key={t.id}
                ticket={t}
                now={now}
                departmentName={t.departmentId ? departmentNameOf(t.departmentId) : null}
                raisedByName={personNameById.get(t.userId) ?? null}
                onApprove={approveTicket}
                onSendBack={sendBackTicket}
                selected={selectedIds.has(t.id)}
                onToggleSelect={toggleSelect}
                compact={compact}
                cardIndex={compact ? undefined : index}
              />
            ))}
          </div>
        </section>
      )}

      {showTasks && (
        <section className="flex flex-col gap-3" aria-label="Delegations">
          <SectionHeading section="delegations" stats={taskStats} now={now} />
          <div className={ROW_GRID[layout]}>
            {visibleTasks.length === 0 && !tasksFailed && <div className="col-span-full"><EmptyState size="compact" icon={CheckCircle2} tone="success" title="No delegations waiting here" /></div>}
            {visibleTasks.map((t, index) => (
              <TaskRow
                key={t.id}
                task={t}
                now={now}
                departmentName={t.departmentId ? departmentNameOf(t.departmentId) : null}
                raisedByName={personNameById.get(t.userId) ?? null}
                onApprove={approveTask}
                onSendBack={sendBackTask}
                selected={selectedIds.has(t.id)}
                onToggleSelect={toggleSelect}
                compact={compact}
                cardIndex={compact ? undefined : index}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
