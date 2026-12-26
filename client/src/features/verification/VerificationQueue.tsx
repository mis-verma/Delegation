import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, CheckCircle2, Inbox, SearchX } from 'lucide-react';
import { useGoBack } from '../../lib/historyBack';
import { setHeaderBack } from '../../components/layout/headerBack';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button, EmptyState, ViewToggle } from '../../components';
import { Breadcrumbs } from '../../components/breadcrumbs';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useTicketsByStatusQuery } from '../tickets/hook';
import { useAuth } from '../../context/AuthContext';
import { canApproveTicket, taskApprovalSubject } from '../../lib/ticketApproval';
import { usePendingTasksQuery } from './usePendingTasksQuery';
import type { Ticket } from '../../api/ticket';
import type { Task } from '../../api/task';
import type { ChecklistInstance } from '../../api/checklistInstances';
import { ChecklistGroupSwitch } from './ChecklistGroupSwitch';
import type { ChecklistSection } from './checklistSections';
import { ApprovalBoard } from './ApprovalBoard';
import { BOARD_LAYOUTS, LAYOUT_KEY, useApprovalLayout } from './approvalLayout';
import { ApprovalList } from './ApprovalList';
import { ApprovalPills, type ApprovalPill } from './ApprovalPills';
import { ApprovalHistory } from './ApprovalHistory';
import { QueueToolbar } from './QueueToolbar';
import { QueueTabBar } from './QueueTabBar';
import { taskWaitingSince, ticketWaitingSince } from './sectionStats';
import { BACK_BUTTON } from './rowParts';
import { ReviewPane, ReviewSheet, type SendBackPayload } from './ReviewPane';
import { ShortcutsHelp } from './ShortcutsHelp';
import { ReviewRail } from './ReviewRail';
import { TicketTaskQueue } from './TicketTaskQueue';
import { approveRun, rejectRun, sendBackRun, type ItemRemark } from './decisionRequests';
import { filterTasks, filterTickets, sortByWaiting, type TicketTaskFilter } from './ticketTaskFilters';
import { useBulkApprove } from './useBulkApprove';
import { useChecklistSections } from './useChecklistSections';
import { useDecidedTodayQuery } from './useChecklistDecisions';
import {
  useAutoLoadPages, useChecklistQueueQuery, useChecklistRows, useNow, useQueueLookups, useVisibleChecklistRows,
} from './useChecklistQueue';
import { useDeferredDecisions } from './useDeferredDecisions';
import { useQueueParams, type QueueParamsPatch } from './useQueueParams';
import { useQueueShortcuts } from './useQueueShortcuts';
import { useRefreshAfterDecision } from './useRefreshAfterDecision';
import { useReviewDraft, type ReviewDraft } from './useReviewDraft';
import { DAY_MS, UNASSIGNED, personKeyOf, type ChecklistRow, type ChecklistView, type QueueTab } from './verificationModel';

// The empty-state message follows the tile the user tapped.
const CAUGHT_UP_COPY: Record<QueueTab, string> = {
  all: 'No checklists, tickets or delegations are waiting for you.',
  checklists: 'No checklists are waiting for your review.',
  tickets: 'No tickets are waiting for verification.',
  delegations: 'No delegations are waiting for verification.',
};

const NO_TICKETS: Ticket[] = [];
const NO_TASKS: Task[] = [];
const OPEN_TAP_GUARD_MS = 450;
const NO_INSTANCES: ChecklistInstance[] = [];

const focusRow = (id: string | null) => {
  if (!id) return;
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(`[data-queue-row="${CSS.escape(id)}"]`);
    el?.focus();
    el?.scrollIntoView({ block: 'nearest' });
  });
};

interface Latest {
  rows: ChecklistRow[];
  openRows: ChecklistRow[];
  activeId: string | null;
  openId: string | null;
  isDesktop: boolean;
  linkedId: string | null;
  draft: ReviewDraft | null;
  patch: (change: QueueParamsPatch, options?: { replace?: boolean }) => void;
}

export const VerificationQueue = () => {
  const { params, patch, searchParams } = useQueueParams();
  const now = useNow();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const { user: viewer } = useAuth();
  const ticketsQuery = useTicketsByStatusQuery('PENDING_APPROVAL');
  const tasksQuery = usePendingTasksQuery('pending_approval');
  const allTickets = ticketsQuery.data?.data ?? NO_TICKETS;
  const tickets = useMemo(() => allTickets.filter((t) => canApproveTicket(viewer, t)), [allTickets, viewer]);
  const allTasks = tasksQuery.data?.data ?? NO_TASKS;
  const tasks = useMemo(() => allTasks.filter((t) => canApproveTicket(viewer, taskApprovalSubject(t))), [allTasks, viewer]);

  const checklistQuery = useChecklistQueueQuery();
  const instances = useMemo(() => checklistQuery.data?.pages.flatMap((p) => p.data) ?? NO_INSTANCES, [checklistQuery.data]);
  const checklistTotal = checklistQuery.data?.pages[0]?.meta?.total ?? instances.length;
  const hasMore = !!checklistQuery.hasNextPage;
  useAutoLoadPages(checklistQuery);
  const lookups = useQueueLookups();
  const waitingChecklistIds = useMemo(() => new Set(instances.map((i) => i.id)), [instances]);
  const allRows = useChecklistRows(instances, lookups);

  // The cards count whole checklists, so a filter on single runs falls back to the list of runs.
  const narrowsRuns = !!(params.dept || params.person || params.age !== 'any' || params.attention);
  const view: ChecklistView = params.group === 'checklist' && narrowsRuns ? 'date' : params.group;
  const filters = useMemo(() => ({ ...params, group: view === 'checklist' ? 'date' as const : view }), [params, view]);
  const changeView = useCallback((group: ChecklistView) => patch(group === 'checklist' ? { group, dept: null, person: null, age: 'any', attention: false } : { group }), [patch]);

  const refresh = useRefreshAfterDecision();
  const { heldIds, hiddenIds, leavingIds, schedule, hold, release } = useDeferredDecisions({ afterSaved: refresh });
  const { rows: visibleRows, counts: pillCounts } = useVisibleChecklistRows(allRows, filters, hiddenIds, now);
  const { sections, openRows, toggleSection, showWholeSection } = useChecklistSections(visibleRows, filters.group);

  const canSeeDecided = viewer?.role !== 'APPROVAL_MANAGER';
  const decisionsQuery = useDecidedTodayQuery(canSeeDecided);
  const decidedToday = useMemo(
    () => (decisionsQuery.data ? new Set(decisionsQuery.data.map((d) => d.instanceId)).size : null),
    [decisionsQuery.data],
  );

  const filtersActive = !!(params.q.trim() || params.store || params.dept || params.person || params.age !== 'any' || params.attention);
  const clearFilters = useCallback(() => patch({ q: '', store: null, dept: null, person: null, age: 'any', attention: false }), [patch]);

  const personNameById = useMemo(() => new Map(lookups.people.map((p) => [p.id, p.name])), [lookups.people]);
  const storeNameById = useMemo(() => new Map(lookups.stores.map((s) => [s.id, s.name])), [lookups.stores]);
  const deptNameById = useMemo(() => new Map(lookups.departments.map((d) => [d.id, d.name])), [lookups.departments]);
  const departmentNameOf = useCallback(
    (id: string | null) => (id && id !== UNASSIGNED ? (deptNameById.get(id) ?? 'Unknown department') : 'No department'),
    [deptNameById],
  );

  const ticketTaskFilter = useMemo<TicketTaskFilter>(() => ({
    store: params.store,
    person: params.person,
    cutoff: params.age === 'any' ? null : now - Number(params.age) * DAY_MS,
    needle: params.q.trim().toLowerCase(),
    personNameById,
    storeNameById,
  }), [params.store, params.person, params.age, params.q, now, personNameById, storeNameById]);
  const filteredTickets = useMemo(() => sortByWaiting(filterTickets(tickets, ticketTaskFilter), ticketWaitingSince, params.sort), [tickets, ticketTaskFilter, params.sort]);
  const filteredTasks = useMemo(() => sortByWaiting(filterTasks(tasks, ticketTaskFilter), taskWaitingSince, params.sort), [tasks, ticketTaskFilter, params.sort]);

  const heldInLoaded = useMemo(() => allRows.reduce((n, r) => n + (heldIds.has(r.id) ? 1 : 0), 0), [allRows, heldIds]);
  const checklistCount = filtersActive || !hasMore ? visibleRows.length : Math.max(visibleRows.length, checklistTotal - heldInLoaded);
  const inDept = <T extends { departmentId: string | null }>(list: T[]) =>
    params.dept ? list.filter((i) => (i.departmentId ?? UNASSIGNED) === params.dept).length : list.length;
  const notHeld = <T extends { id: string }>(list: T[]) => list.filter((i) => !heldIds.has(i.id));
  const heldTickets = tickets.length - notHeld(tickets).length;
  const heldTasks = tasks.length - notHeld(tasks).length;
  const ticketTotal = Math.max(0, tickets.length - heldTickets);
  const taskTotal = Math.max(0, tasks.length - heldTasks);
  const ticketCount = filtersActive ? inDept(notHeld(filteredTickets)) : ticketTotal;
  const taskCount = filtersActive ? inDept(notHeld(filteredTasks)) : taskTotal;
  const countsPending = checklistQuery.isPending || ticketsQuery.isPending || tasksQuery.isPending;
  const counts = useMemo(
    () => (countsPending ? null : { all: checklistCount + ticketCount + taskCount, checklists: checklistCount, tickets: ticketCount, delegations: taskCount }),
    [countsPending, checklistCount, ticketCount, taskCount],
  );

  const [cursor, setCursor] = useState<string | null>(null);
  const rowById = useMemo(() => new Map(visibleRows.map((r) => [r.id, r])), [visibleRows]);
  // The side-by-side review is a page of its own, so it lives in the URL. The phone sheet closes on Back by
  // itself, so it stays out of the URL: otherwise the next Back would land on the closed review again.
  const [sheetId, setSheetId] = useState<string | null>(null);
  const wantedId = isDesktop ? params.open : (sheetId ?? params.open);
  const openRow = wantedId ? (rowById.get(wantedId) ?? null) : null;
  const activeId = openRow?.id ?? (cursor && openRows.some((r) => r.id === cursor) ? cursor : null);
  const draft = useReviewDraft(openRow?.id ?? null);
  const [pendingSend, setPendingSend] = useState<{ id: string; itemId: string | null } | null>(null);
  if (pendingSend && openRow?.id === pendingSend.id) {
    setPendingSend(null);
    if (pendingSend.itemId) draft.startPickFor(pendingSend.id, pendingSend.itemId);
    else draft.setSending(true);
  }
  const [helpOpen, setHelpOpen] = useState(false);

  const latest = useRef<Latest>({ rows: visibleRows, openRows, activeId, openId: openRow?.id ?? null, isDesktop, linkedId: params.open, draft, patch });
  useEffect(() => {
    latest.current = { rows: visibleRows, openRows, activeId, openId: openRow?.id ?? null, isDesktop, linkedId: params.open, draft, patch };
  });
  const openedAt = useRef(0);
  const openRowId = openRow?.id ?? null;
  useEffect(() => {
    if (openRowId) openedAt.current = Date.now();
  }, [openRowId]);

  const showRun = useCallback((id: string | null) => {
    const { isDesktop: wide, linkedId, patch: update } = latest.current;
    setSheetId(wide ? null : id);
    if (wide || linkedId) update({ open: wide ? id : null });
  }, []);

  const advanceFrom = useCallback((id: string) => {
    const { rows: allVisible, openRows: shown, activeId: current, openId, isDesktop: wide } = latest.current;
    const rows = shown.some((r) => r.id === id) ? shown : allVisible;
    const idx = rows.findIndex((r) => r.id === id);
    const next = idx < 0 ? null : (rows[idx + 1] ?? rows[idx - 1] ?? null);
    const rowEl = document.querySelector(`[data-queue-row="${CSS.escape(id)}"]`)?.closest('li');
    const hadFocus = !!rowEl && rowEl.contains(document.activeElement);
    if (openId !== id && (!wide || (current !== id && !hadFocus))) return;
    setCursor(next?.id ?? null);
    // Deciding a checklist from its full detail view goes back to the list rather than
    // straight into the next one's detail — jumping into the next run felt like it opened
    // mid-way through, with no chance to see it land in the list first.
    if (openId === id) showRun(null);
    focusRow(next?.id ?? null);
  }, [showRun]);

  const approve = useCallback((id: string, itemRemarks?: ItemRemark[]) => {
    const { rows, openId, draft: current } = latest.current;
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    if (openId === id && Date.now() - openedAt.current < OPEN_TAP_GUARD_MS) return;
    if (openId === id && current && current.pickedIds.length > 0) {
      toast('Untick the questions first, or send them back.');
      return;
    }
    if (openId === id) current?.reset();
    advanceFrom(id);
    schedule({ id, kind: 'checklist', verb: 'Approved', label: row.instance.title, run: approveRun(id, itemRemarks) });
  }, [advanceFrom, schedule]);

  const sendBack = useCallback((row: ChecklistRow, payload: SendBackPayload) => {
    latest.current.draft?.reset();
    advanceFrom(row.id);
    schedule({
      id: row.id,
      kind: 'checklist',
      verb: payload.itemIds.length ? `Sent ${payload.itemIds.length} back from` : 'Sent back',
      label: row.instance.title,
      run: payload.itemIds.length ? sendBackRun(row.id, payload.itemIds, payload.note, payload.fixByHours, payload.photoOnlyItemIds) : rejectRun(row.id, payload.note, payload.fixByHours),
    });
  }, [advanceFrom, schedule]);

  const approveFromPane = useCallback((row: ChecklistRow, itemRemarks?: ItemRemark[]) => approve(row.id, itemRemarks), [approve]);

  const openRun = useCallback((id: string) => {
    setCursor(id);
    setPendingSend(null);
    showRun(id);
  }, [showRun]);

  const closeRun = useCallback(() => {
    setPendingSend(null);
    showRun(null);
  }, [showRun]);

  const startSendBack = useCallback((id: string) => {
    const { openId, draft: current } = latest.current;
    setCursor(id);
    if (openId === id && current) {
      current.setSending(true);
    } else {
      current?.startSendBackFor(id);
      setPendingSend({ id, itemId: null });
      showRun(id);
    }
  }, [showRun]);

  const move = useCallback((delta: number) => {
    const { openRows: rows, activeId: current } = latest.current;
    if (rows.length === 0) return;
    const idx = current ? rows.findIndex((r) => r.id === current) : -1;
    const target = idx < 0 ? (delta > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, idx + delta));
    const id = rows[target].id;
    setCursor(id);
    setPendingSend(null);
    focusRow(id);
  }, []);

  useQueueShortcuts({
    enabled: view !== 'checklist' && params.view === 'waiting' && (params.tab === 'all' || params.tab === 'checklists'),
    sheetOpen: !!openRow,
    onNext: () => move(1),
    onPrevious: () => move(-1),
    onApprove: () => { const id = latest.current.activeId; if (id) approve(id); },
    onSendBack: () => { const id = latest.current.activeId; if (id) startSendBack(id); },
    onOpen: () => { const id = latest.current.activeId; if (id) openRun(id); },
    onClose: () => { if (latest.current.openId) closeRun(); },
    onHelp: () => setHelpOpen(true),
  });

  const cleanRows = useMemo(() => visibleRows.filter((r) => r.risk.clean), [visibleRows]);
  const closeIfApproved = useCallback((ids: string[]) => {
    const { openId } = latest.current;
    if (openId && ids.includes(openId)) showRun(null);
  }, [showRun]);
  const { bulk, approveMany, approveClean } = useBulkApprove({ hold, release, refresh, onStart: closeIfApproved });
  const approveAllClean = useCallback(() => approveClean(cleanRows.map((r) => r.id), filtersActive), [approveClean, cleanRows, filtersActive]);
  const approveSectionClean = useCallback((section: ChecklistSection) => approveClean(section.cleanIds, filtersActive, section), [approveClean, filtersActive]);

  const approveEverything = useCallback(() => approveMany(visibleRows.map((r) => r.id), {
    title: `Approve all ${visibleRows.length} ${visibleRows.length === 1 ? 'checklist' : 'checklists'}?`,
    description: `${filtersActive ? 'Every checklist in your current view' : 'Every checklist waiting here'} is approved right away, including ones with failed answers or missing photos. Use this only when you have already checked them.`,
  }), [approveMany, visibleRows, filtersActive]);

  const pill: ApprovalPill | null = params.attention && params.age === 'any' ? 'attention' : params.age === '1' && !params.attention ? 'old' : params.attention || params.age !== 'any' ? null : 'waiting';
  const pickPill = useCallback((next: ApprovalPill) => patch({ attention: next === 'attention', age: next === 'old' ? '1' : 'any' }), [patch]);
  const { refetch: refetchChecklists, fetchNextPage } = checklistQuery;
  const retryChecklists = useCallback(() => { void refetchChecklists(); }, [refetchChecklists]);
  const loadMore = useCallback(() => { void fetchNextPage(); }, [fetchNextPage]);

  const checklistsWaiting = Math.max(0, checklistTotal - heldInLoaded);
  const reviewedCount = decidedToday === null ? null : decidedToday + heldInLoaded;
  const dayTotal = reviewedCount === null ? 0 : reviewedCount + checklistsWaiting;
  const loadingTotals = checklistQuery.isPending || ticketsQuery.isPending || tasksQuery.isPending;

  const checklistsFailed = checklistQuery.isError && !checklistQuery.data;
  const ticketsFailed = ticketsQuery.isError && !ticketsQuery.data;
  const tasksFailed = tasksQuery.isError && !tasksQuery.data;

  const counter = reviewedCount !== null && dayTotal > 0 ? (
    <span role="status" className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-border/60 bg-surface t-meta font-display font-medium text-text-secondary tabular-nums">
      <CheckCheck size={14} aria-hidden className="text-success" />
      {reviewedCount}/{dayTotal} reviewed
    </span>
  ) : null;

  const showChecklists = params.tab === 'all' || params.tab === 'checklists';
  const [layout, setLayout] = useApprovalLayout('board');
  const showBoard = showChecklists && view === 'checklist';
  const showTicketTask = params.tab !== 'checklists';
  const approvesEverything = viewer?.role === 'ADMIN';
  const bulkCount = approvesEverything ? visibleRows.length : cleanRows.length;
  const approveAction = showChecklists && bulkCount > 0 ? (
    <Button
      className="shrink-0 bg-success-strong text-white hover:bg-success-strong/90 hover:text-white h-10 pointer-coarse:h-12"
      disabled={!!bulk}
      isLoading={!!bulk}
      onClick={() => void (approvesEverything ? approveEverything() : approveAllClean())}
    >
      {bulk ? `Approving ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}` : <>{approvesEverything ? 'Approve all' : 'Approve ready'}<span className="max-sm:hidden tabular-nums"> ({bulkCount})</span></>}
    </Button>
  ) : null;
  const ticketTaskFailed = useMemo(() => ({ tickets: ticketsQuery.isError, tasks: tasksQuery.isError }), [ticketsQuery.isError, tasksQuery.isError]);

  // The count for the tile the user is on. One empty state covers the whole page, so the lists stay quiet.
  const shownCount = params.tab === 'tickets' ? ticketCount : params.tab === 'delegations' ? taskCount : params.tab === 'checklists' ? checklistCount : (counts?.all ?? null);
  const nothingHere = !loadingTotals && !checklistsFailed && !ticketsFailed && !tasksFailed && shownCount === 0;

  const rootHref = useMemo(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('dept');
    next.delete('open');
    const query = next.toString();
    return query ? `/verify?${query}` : '/verify';
  }, [searchParams]);

  const openDepartment = useCallback((id: string) => patch({ dept: id }, { replace: false }), [patch]);
  const clearDepartment = useCallback(() => patch({ dept: null }), [patch]);
  const showAllSections = useCallback(() => patch({ tab: 'all', open: null }), [patch]);
  const retryAll = useCallback(() => {
    if (ticketsQuery.isError) void ticketsQuery.refetch();
    if (tasksQuery.isError) void tasksQuery.refetch();
  }, [ticketsQuery, tasksQuery]);
  const retryEverything = () => {
    if (checklistsFailed) void checklistQuery.refetch();
    if (ticketsFailed) void ticketsQuery.refetch();
    if (tasksFailed) void tasksQuery.refetch();
  };
  const goBack = useGoBack('/');
  const closeHelp = useCallback(() => setHelpOpen(false), []);

  // Wide screens review beside the list. Phones and tablets review in a sheet over it, so the list keeps its place.
  const reviewing = params.view === 'waiting' ? openRow : null;
  const detailOpen = isDesktop && !!reviewing;
  useEffect(() => {
    setHeaderBack({ label: detailOpen ? 'Back to list' : 'Back', onBack: detailOpen ? closeRun : goBack });
    return () => setHeaderBack(null);
  }, [detailOpen, closeRun, goBack]);

  if (openRow && detailOpen) {
    const fromPerson = visibleRows.filter((r) => personKeyOf(r) === personKeyOf(openRow));
    return (
      <div className="view-enter flex flex-col gap-3 sm:gap-4 pt-2.5 w-full max-w-4xl lg:max-w-none mx-auto">
        <button type="button" onClick={closeRun} className={cn(BACK_BUTTON, 'w-fit max-md:hidden')}>
          <ArrowLeft size={16} aria-hidden />
          Back to list
        </button>
        <div className={cn('flex flex-col gap-4', fromPerson.length > 1 && 'lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[19rem_minmax(0,1fr)]')}>
          {fromPerson.length > 1 && <ReviewRail rows={fromPerson} openRow={openRow} onOpen={openRun} />}
          <div key={openRow.id} className="view-enter min-w-0">
            <ReviewPane showKeys row={openRow} draft={draft} onApprove={approveFromPane} onSendBack={sendBack} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-enter flex flex-col gap-3 sm:gap-4 pt-2.5 w-full max-w-(--container-width) mx-auto">
      <div className="flex items-center justify-between gap-3 max-sm:hidden">
        <button type="button" onClick={goBack} className={cn(BACK_BUTTON, 'max-md:hidden')}>
          <ArrowLeft size={16} aria-hidden />
          Back
        </button>
        {counter}
      </div>

      <QueueToolbar
        params={params}
        patch={patch}
        lookups={lookups}
        attentionAvailable={showChecklists}
        filtersActive={filtersActive}
        onClear={clearFilters}
        shownCount={shownCount}
        leading={params.view === 'waiting' ? <QueueTabBar tab={params.tab} counts={counts} onChange={(tab) => patch({ tab, open: null })} /> : undefined}
        trailing={approveAction}
      />

      {(checklistsFailed || ticketsFailed || tasksFailed) && !checklistQuery.isPending && (
        <button type="button" onClick={retryEverything} className="self-start t-meta font-display font-semibold text-danger underline-offset-2 hover:underline cursor-pointer">
          Some sections did not load. Try again
        </button>
      )}

      {nothingHere && !showBoard && (filtersActive ? (
        <EmptyState
          icon={SearchX}
          title="Nothing matches these filters"
          description="Try another store, person or age, or clear the search."
          action={{ label: 'Clear filters', onClick: clearFilters }}
        />
      ) : (
        <EmptyState
          icon={CheckCircle2}
          tone="success"
          title="All caught up"
          description={CAUGHT_UP_COPY[params.tab]}
          action={params.tab === 'all' ? undefined : { label: 'Show everything waiting', onClick: showAllSections, icon: Inbox }}
        />
      ))}

      {params.dept && showTicketTask && (
        <Breadcrumbs items={[{ label: 'Verification', to: rootHref }, { label: departmentNameOf(params.dept) }]} />
      )}

      {showChecklists && (showBoard || pillCounts.waiting > 0 || checklistQuery.isPending) && (
        <div className="flex items-center justify-between gap-2">
          {params.tab === 'checklists' && !showBoard
            ? <ApprovalPills counts={checklistQuery.isPending ? null : pillCounts} active={pill} onPick={pickPill} />
            : <h2 className="t-section font-display font-bold text-text">Checklists</h2>}
          <div className="flex shrink-0 items-center gap-2">
            {showBoard && <ViewToggle iconOnly shortcuts={false} tabs={BOARD_LAYOUTS} value={layout} onChange={setLayout} storageKey={LAYOUT_KEY.board} />}
            <ChecklistGroupSwitch value={view} onChange={changeView} />
          </div>
        </div>
      )}

      {showBoard && <ApprovalBoard search={params.q} storeId={params.store} layout={layout} />}

      {showChecklists && !showBoard && (
        <ApprovalList
          sections={sections}
          leavingIds={leavingIds}
          activeId={isDesktop ? activeId : null}
          groupedByDay={view === 'date'}
          acrossDepartments
          busy={!!bulk}
          isPending={checklistQuery.isPending}
          loadFailed={checklistsFailed}
          onRetry={retryChecklists}
          hasMore={hasMore}
          remaining={Math.max(0, checklistTotal - instances.length)}
          isFetchingMore={checklistQuery.isFetchingNextPage}
          onLoadMore={loadMore}
          onToggleSection={toggleSection}
          onShowSection={showWholeSection}
          onApproveClean={approveSectionClean}
          onOpen={openRun}
          onApprove={approve}
          onSendBack={startSendBack}
        />
      )}

      {showTicketTask && (
        <TicketTaskQueue
          tab={params.tab}
          tickets={filteredTickets}
          tasks={filteredTasks}
          isPending={ticketsQuery.isPending || tasksQuery.isPending}
          departmentId={params.dept}
          departmentNameOf={departmentNameOf}
          filtersActive={filtersActive}
          hideEmpty={nothingHere}
          failed={ticketTaskFailed}
          onRetry={retryAll}
          onShowAll={showAllSections}
          onOpenDepartment={openDepartment}
          onClearDepartment={clearDepartment}
          onClearFilters={clearFilters}
          now={now}
          personNameById={personNameById}
          decisions={{ heldIds, schedule, hold, release }}
          refresh={refresh}
          layout="cards"
        />
      )}

      {showChecklists && canSeeDecided && (
        <ApprovalHistory waitingIds={waitingChecklistIds} />
      )}

      <ReviewSheet showKeys row={reviewing} draft={draft} onApprove={approveFromPane} onSendBack={sendBack} onClose={closeRun} />
      <ShortcutsHelp open={helpOpen} onClose={closeHelp} />
    </div>
  );
};
