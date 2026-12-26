import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CheckCircle2, SearchX, ShieldCheck } from 'lucide-react';
import { Button, EmptyState, PageHeader, SearchField, ViewToggle } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useUrlText } from '../../../lib/useUrlText';
import { isHeadRole } from '../../../lib/departmentHead';
import { ApprovalBoard } from '../../verification/ApprovalBoard';
import { ApprovalList } from '../../verification/ApprovalList';
import { ApprovalPills, type ApprovalPill } from '../../verification/ApprovalPills';
import { BOARD_LAYOUTS, LAYOUT_KEY, useApprovalLayout } from '../../verification/approvalLayout';
import { ChecklistGroupSwitch } from '../../verification/ChecklistGroupSwitch';
import { ReviewSheet, type SendBackPayload } from '../../verification/ReviewPane';
import { approveRun, rejectRun, sendBackRun, type ItemRemark } from '../../verification/decisionRequests';
import {
  useAutoLoadPages, useChecklistQueueQuery, useChecklistRows, useNow, useQueueLookups, useVisibleChecklistRows, type ChecklistFilters,
} from '../../verification/useChecklistQueue';
import type { ChecklistSection } from '../../verification/checklistSections';
import { useBulkApprove } from '../../verification/useBulkApprove';
import { useChecklistSections } from '../../verification/useChecklistSections';
import { useDeferredDecisions } from '../../verification/useDeferredDecisions';
import { useRefreshAfterDecision } from '../../verification/useRefreshAfterDecision';
import { useReviewDraft } from '../../verification/useReviewDraft';
import type { ChecklistRow, ChecklistView } from '../../verification/verificationModel';
import type { ChecklistInstance } from '../../../api/checklistInstances';

const NO_INSTANCES: ChecklistInstance[] = [];

const OLDEST_FIRST: ChecklistFilters = { q: '', store: null, dept: null, person: null, age: 'any', attention: false, sort: 'oldest', group: 'date' };

const isPill = (value: string | null): value is ApprovalPill => value === 'old' || value === 'attention';

export const ChecklistApprovals = ({ embedded = false }: { embedded?: boolean }) => {
  const { user } = useAuth();
  const now = useNow();
  const query = useChecklistQueueQuery();
  useAutoLoadPages(query);
  const instances = useMemo(() => query.data?.pages.flatMap((p) => p.data) ?? NO_INSTANCES, [query.data]);
  const total = query.data?.pages[0]?.meta?.total ?? instances.length;
  const lookups = useQueueLookups();
  const allRows = useChecklistRows(instances, lookups);

  const refresh = useRefreshAfterDecision();
  const { heldIds, hiddenIds, leavingIds, schedule, hold, release } = useDeferredDecisions({ afterSaved: refresh });

  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const show = params.get('show');
  const pill: ApprovalPill = isPill(show) ? show : 'waiting';
  const [layout, setLayout] = useApprovalLayout('board');
  const byChecklist = pill === 'waiting' && params.get('by') !== 'date';
  const patch = useCallback((change: Record<string, string>) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    for (const [key, value] of Object.entries(change)) if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true }), [setParams]);
  const [text, setText] = useUrlText(search, useCallback((q: string) => patch({ q }), [patch]));
  const pickPill = useCallback((next: ApprovalPill) => patch({ show: next === 'waiting' ? '' : next }), [patch]);
  const changeView = useCallback((view: ChecklistView) => patch({ by: view === 'checklist' ? '' : view, show: '' }), [patch]);
  const clearFilters = useCallback(() => patch({ q: '', show: '' }), [patch]);

  const filters = useMemo<ChecklistFilters>(
    () => ({ ...OLDEST_FIRST, q: search, age: pill === 'old' ? '1' : 'any', attention: pill === 'attention' }),
    [search, pill],
  );
  const { rows, counts } = useVisibleChecklistRows(allRows, filters, hiddenIds, now);
  const { sections, toggleSection, showWholeSection } = useChecklistSections(rows, 'date');
  const filtersActive = !!search || pill !== 'waiting';
  const { bulk, approveClean } = useBulkApprove({ hold, release, refresh });
  const approveSectionClean = useCallback((section: ChecklistSection) => approveClean(section.cleanIds, filtersActive, section), [approveClean, filtersActive]);
  const cleanIds = useMemo(() => rows.filter((row) => row.risk.clean).map((row) => row.id), [rows]);

  const [openId, setOpenId] = useState<string | null>(null);
  const openRow = useMemo(() => rows.find((r) => r.id === openId) ?? null, [rows, openId]);
  const draft = useReviewDraft(openRow?.id ?? null);
  const { startSendBackFor } = draft;

  const heldInLoaded = allRows.reduce((n, r) => n + (heldIds.has(r.id) ? 1 : 0), 0);
  const waiting = Math.max(0, total - heldInLoaded);

  const latestRows = useRef(rows);
  useEffect(() => { latestRows.current = rows; });
  const approve = useCallback((id: string, itemRemarks?: ItemRemark[]) => {
    const row = latestRows.current.find((r) => r.id === id);
    if (!row) return;
    setOpenId(null);
    schedule({ id, kind: 'checklist', verb: 'Approved', label: row.instance.title, run: approveRun(id, itemRemarks) });
  }, [schedule]);

  const sendBack = useCallback((row: ChecklistRow, payload: SendBackPayload) => {
    setOpenId(null);
    schedule({
      id: row.id,
      kind: 'checklist',
      verb: 'Sent back',
      label: row.instance.title,
      run: payload.itemIds.length ? sendBackRun(row.id, payload.itemIds, payload.note, payload.fixByHours, payload.photoOnlyItemIds) : rejectRun(row.id, payload.note, payload.fixByHours),
    });
  }, [schedule]);

  const approveFromSheet = useCallback((row: ChecklistRow, itemRemarks?: ItemRemark[]) => approve(row.id, itemRemarks), [approve]);
  const startSendBack = useCallback((id: string) => { startSendBackFor(id); setOpenId(id); }, [startSendBackFor]);
  const closeSheet = useCallback(() => setOpenId(null), []);

  const { refetch, fetchNextPage } = query;
  const retry = useCallback(() => { void refetch(); }, [refetch]);
  const loadMore = useCallback(() => { void fetchNextPage(); }, [fetchNextPage]);
  const loadFailed = query.isError && !query.data;

  return (
    <div className="flex w-full flex-col gap-4">
      {!embedded && (
        <PageHeader icon={ShieldCheck} title="Checklist approvals" subtitle={waiting > 0 ? `${waiting} waiting for you` : 'Checklists sent in for your approval'} />
      )}

      {(byChecklist || query.isPending || allRows.length > 0) && (
        <div className="sticky top-0 z-20 -my-2 flex flex-col gap-2 bg-background py-2 lg:flex-row-reverse lg:items-center lg:gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 lg:justify-end">
            <SearchField value={text} onChange={setText} label="Search checklists" placeholder="Search" />
            {cleanIds.length > 0 && (
              <Button
                className="h-11 shrink-0 bg-success-strong text-white hover:bg-success-strong/90 hover:text-white pointer-fine:sm:h-9"
                isLoading={!!bulk}
                disabled={!!bulk}
                onClick={() => { void approveClean(cleanIds, filtersActive); }}
              >
                {bulk ? `Approving ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}` : `Approve ${cleanIds.length} ready`}
              </Button>
            )}
          </div>
          <div className="flex min-w-0 items-center justify-between gap-2 lg:justify-start">
            {byChecklist
              ? <h2 className="t-section font-display font-bold text-text lg:sr-only">Checklists</h2>
              : <ApprovalPills counts={query.isPending ? null : counts} active={pill} onPick={pickPill} />}
            <div className="flex shrink-0 items-center gap-2">
              {byChecklist && <ViewToggle iconOnly shortcuts={false} tabs={BOARD_LAYOUTS} value={layout} onChange={setLayout} storageKey={LAYOUT_KEY.board} />}
              <ChecklistGroupSwitch value={byChecklist ? 'checklist' : 'date'} onChange={changeView} byDepartment={false} />
            </div>
          </div>
        </div>
      )}

      {byChecklist && <ApprovalBoard search={search} layout={layout} />}

      {!byChecklist && !query.isPending && !loadFailed && rows.length === 0 && (filtersActive ? (
        <EmptyState
          icon={SearchX}
          title="No checklists match"
          description="Try another name, or show everything that is waiting."
          action={{ label: 'Show all', onClick: clearFilters }}
        />
      ) : (
        <EmptyState icon={CheckCircle2} tone="success" title="All caught up" description="No checklists are waiting for your approval." />
      ))}

      {!byChecklist && (
        <ApprovalList
          sections={sections}
          leavingIds={leavingIds}
          activeId={null}
          groupedByDay
          acrossDepartments={!isHeadRole(user?.role)}
          busy={!!bulk}
          isPending={query.isPending}
          loadFailed={loadFailed}
          onRetry={retry}
          hasMore={!!query.hasNextPage}
          remaining={Math.max(0, total - instances.length)}
          isFetchingMore={query.isFetchingNextPage}
          onLoadMore={loadMore}
          onToggleSection={toggleSection}
          onShowSection={showWholeSection}
          onApproveClean={approveSectionClean}
          onOpen={setOpenId}
          onApprove={approve}
          onSendBack={startSendBack}
        />
      )}

      <ReviewSheet row={openRow} draft={draft} onApprove={approveFromSheet} onSendBack={sendBack} onClose={closeSheet} />
    </div>
  );
};
