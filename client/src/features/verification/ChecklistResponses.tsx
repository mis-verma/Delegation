import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Inbox } from 'lucide-react';
import { Button, EmptyState, InlineError, Skeleton, ViewToggle } from '../../components';
import { TableSkeleton } from '../../components/dataTable';
import type { ApprovalBoardEntry, ApprovalResponse, ApprovalResponseStatus } from '../../api/checklistInstances';
import { useAuth } from '../../context/AuthContext';
import { useGoBack } from '../../lib/historyBack';
import { cn } from '@/lib/utils';
import { isHeadRole } from '../checklist/approvalStage';
import { useOrgToday } from '../checklist/useOrgToday';
import { countsAfter, entryKey, responsesPath } from './approvalBoard';
import { LAYOUT_KEY, RESPONSE_LAYOUTS, useApprovalLayout } from './approvalLayout';
import { ApprovalCard } from './ApprovalCard';
import { ApprovalListSkeleton } from './ApprovalList';
import { CARD_GRID, SECTION_BOX } from './cardGrid';
import { dayHeading } from './checklistSections';
import { approveRun, rejectRun, sendBackRun, type ItemRemark } from './decisionRequests';
import { FilterPills } from '../../components/filterPills';
import { RangeFooter } from './RangeFooter';
import { ResponseCard } from './ResponseCard';
import { ResponseSheet } from './ResponseSheet';
import { ResponsesTable } from './ResponsesTable';
import { responseStateOf, type ResponseState } from './responseState';
import { ReviewSheet, type SendBackPayload } from './ReviewPane';
import { BACK_BUTTON } from './rowParts';
import { ALL_LOOK, APPROVED_LOOK, PENDING_LOOK, SENT_BACK_LOOK } from './statusPills';
import { StoreSwitch } from './StoreSwitch';
import { useApprovalRange, useApprovalResponsesQuery, useBoardGroup } from './useApprovalBoard';
import { useBulkApprove } from './useBulkApprove';
import { useChecklistRows, useQueueLookups } from './useChecklistQueue';
import { useDeferredDecisions } from './useDeferredDecisions';
import { useRefreshAfterDecision } from './useRefreshAfterDecision';
import { useReviewDraft } from './useReviewDraft';
import type { ChecklistRow } from './verificationModel';

type StatusPill = 'all' | ApprovalResponseStatus;

const NO_RESPONSES: ApprovalResponse[] = [];

const NOTHING: Record<StatusPill, string> = {
  all: 'No responses came in for this checklist.',
  pending: 'Nothing here is waiting for you.',
  approved: 'Nothing has been approved here.',
  sent_back: 'Nothing has been sent back here.',
};

const isStatus = (value: string | null): value is ApprovalResponseStatus => value === 'pending' || value === 'approved' || value === 'sent_back';

interface StoreResponsesProps {
  definitionId: string;
  storeId: string;
}

const StoreResponses = ({ definitionId, storeId }: StoreResponsesProps) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const wanted = params.get('status');
  const pill: StatusPill = isStatus(wanted) ? wanted : 'all';
  const [days, setDays] = useApprovalRange();
  const [layout, setLayout] = useApprovalLayout('responses');
  const today = useOrgToday();
  const { user } = useAuth();
  const isHead = isHeadRole(user?.role);
  const goBack = useGoBack('/checklists/approvals');

  const query = useApprovalResponsesQuery(definitionId, storeId, days, pill === 'all' ? undefined : pill);
  const { data, isPending, isPlaceholderData, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = query;
  const { entry: known, stores } = useBoardGroup(definitionId, storeId, days);
  const responses = useMemo(() => data?.pages.flatMap((page) => page.data) ?? NO_RESPONSES, [data]);
  const responseById = useMemo(() => new Map(responses.map((response) => [response.id, response])), [responses]);
  const meta = data?.pages[0]?.meta;
  const checklist = meta?.checklist ?? known;
  const rows = useChecklistRows(responses, useQueueLookups());

  const refresh = useRefreshAfterDecision();
  const { heldIds, hiddenIds, leavingIds, schedule, hold, release } = useDeferredDecisions({ afterSaved: refresh });
  const { bulk, approveClean } = useBulkApprove({ hold, release, refresh });
  const [sentBackIds, setSentBackIds] = useState<ReadonlySet<string>>(() => new Set());

  const waitsForMe = useCallback((id: string) => !!responseById.get(id)?.canDecide, [responseById]);
  /** What became of a response, counting a decision made here that is still being saved. */
  const stateNow = useCallback((id: string): ResponseState => {
    const response = responseById.get(id);
    if (!response) return 'approved';
    if (!heldIds.has(id) || !response.canDecide) return responseStateOf(response);
    if (sentBackIds.has(id)) return 'sent_back';
    return isHead && response.approvalStage === 'HOD' ? 'with_pc' : 'approved';
  }, [responseById, heldIds, sentBackIds, isHead]);

  const shown = useMemo(() => rows.filter(({ id }) => {
    if (pill === 'all') return true;
    if (pill === 'pending') return waitsForMe(id) && !hiddenIds.has(id);
    return (!waitsForMe(id) || heldIds.has(id)) && stateNow(id) === pill;
  }), [rows, pill, waitsForMe, hiddenIds, heldIds, stateNow]);
  const cleanIds = useMemo(() => shown.filter((row) => row.risk.clean && waitsForMe(row.id) && !heldIds.has(row.id)).map((row) => row.id), [shown, waitsForMe, heldIds]);

  const counts = useMemo(() => {
    const saved = meta?.counts ?? known;
    if (!saved) return null;
    const decided = responses.filter((response) => response.canDecide && heldIds.has(response.id));
    return countsAfter(saved, decided.map((response) => stateNow(response.id)));
  }, [meta, known, responses, heldIds, stateNow]);

  const [openId, setOpenId] = useState<string | null>(null);
  const opened = useMemo(() => rows.find((row) => row.id === openId) ?? null, [rows, openId]);
  const openRow = opened && waitsForMe(opened.id) && !heldIds.has(opened.id) ? opened : null;
  const decidedRow = opened && !waitsForMe(opened.id) ? opened : null;
  const draft = useReviewDraft(openRow?.id ?? null);
  const { startSendBackFor } = draft;
  const closeSheet = useCallback(() => setOpenId(null), []);
  const startSendBack = useCallback((id: string) => { startSendBackFor(id); setOpenId(id); }, [startSendBackFor]);

  const headingOf = (row: ChecklistRow) => {
    if (row.multiDay) return row.periodText;
    const { label, detail } = dayHeading(row.dayKey, today);
    return `${label}, ${detail}`;
  };
  const name = checklist?.name ?? 'this checklist';
  const severalStores = !!stores && stores.length > 1;

  const markSentBack = useCallback((id: string, back: boolean) => setSentBackIds((prev) => {
    if (prev.has(id) === back) return prev;
    const next = new Set(prev);
    if (back) next.add(id);
    else next.delete(id);
    return next;
  }), []);
  const approve = useCallback((id: string, itemRemarks?: ItemRemark[]) => {
    setOpenId(null);
    markSentBack(id, false);
    schedule({ id, kind: 'checklist', verb: 'Approved', label: name, run: approveRun(id, itemRemarks) });
  }, [schedule, markSentBack, name]);
  const approveFromSheet = useCallback((row: ChecklistRow, itemRemarks?: ItemRemark[]) => approve(row.id, itemRemarks), [approve]);
  const sendBack = useCallback(({ id }: ChecklistRow, { itemIds, note, fixByHours, photoOnlyItemIds }: SendBackPayload) => {
    setOpenId(null);
    markSentBack(id, true);
    schedule({
      id,
      kind: 'checklist',
      verb: 'Sent back',
      label: name,
      run: itemIds.length ? sendBackRun(id, itemIds, note, fixByHours, photoOnlyItemIds) : rejectRun(id, note, fixByHours),
    });
  }, [schedule, markSentBack, name]);

  const pickPill = useCallback((next: StatusPill) => setParams((prev) => {
    const nextParams = new URLSearchParams(prev);
    if (next === 'all') nextParams.delete('status');
    else nextParams.set('status', next);
    return nextParams;
  }, { replace: true }), [setParams]);

  const openStore = (store: ApprovalBoardEntry) => {
    const status = pill === 'all' ? '' : `&status=${pill}`;
    void navigate(`${responsesPath(store, days)}${status}`, { replace: true });
  };

  const pills = [
    { ...ALL_LOOK, key: 'all' as const, label: 'All', count: counts?.total ?? null },
    { ...PENDING_LOOK, key: 'pending' as const, label: 'Pending', count: counts?.pending ?? null },
    { ...APPROVED_LOOK, key: 'approved' as const, label: 'Approved', count: counts?.approved ?? null },
    { ...SENT_BACK_LOOK, key: 'sent_back' as const, label: 'Sent back', count: counts?.sentBack ?? null },
  ];

  return (
    <div className="mx-auto flex w-full max-w-(--container-width) flex-col gap-3 pt-2.5">
      <button type="button" onClick={goBack} className={cn(BACK_BUTTON, 'w-fit max-md:hidden')}>
        <ArrowLeft size={16} aria-hidden />
        Back
      </button>
      {checklist ? (
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h1 className="t-title font-display font-bold tracking-tight text-text">{checklist.name}</h1>
            {!severalStores && <p className="t-meta font-display text-text-muted">{checklist.storeName}</p>}
          </div>
          <div className="shrink-0"><ViewToggle iconOnly shortcuts={false} tabs={RESPONSE_LAYOUTS} value={layout} onChange={setLayout} storageKey={LAYOUT_KEY.responses} /></div>
        </header>
      ) : isPending ? (
        <div className="flex flex-col gap-2" aria-hidden><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-24" /></div>
      ) : <h1 className="t-title font-display font-bold tracking-tight text-text">Responses</h1>}

      {severalStores && <StoreSwitch stores={stores} value={entryKey({ definitionId, storeId })} onPick={openStore} />}

      <div className="sticky top-0 z-20 -my-1 flex flex-col gap-2 bg-background py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <FilterPills label="Show responses" pills={pills} active={pill} onPick={pickPill} />
        {cleanIds.length > 0 && (
          <Button
            className="h-11 shrink-0 bg-success-strong text-white hover:bg-success-strong/90 hover:text-white pointer-fine:sm:h-9"
            isLoading={!!bulk}
            disabled={!!bulk}
            onClick={() => { cleanIds.forEach((id) => markSentBack(id, false)); void approveClean(cleanIds, pill !== 'all'); }}
          >
            {bulk ? `Approving ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}` : `Approve ${cleanIds.length} ready`}
          </Button>
        )}
      </div>

      {isPending && storeId ? (layout === 'table' ? <TableSkeleton label="Loading responses" /> : <ApprovalListSkeleton />) : query.isError && !data ? (
        <InlineError message="We couldn't load the responses. Check your connection and try again." onRetry={() => void refetch()} />
      ) : shown.length > 0 && layout === 'table' ? (
        <ResponsesTable
          name={name}
          storeName={checklist?.storeName ?? ''}
          lines={shown.map((row) => ({ row, heading: headingOf(row), state: waitsForMe(row.id) && !heldIds.has(row.id) ? 'pending' : stateNow(row.id) }))}
          onOpen={setOpenId}
          onApprove={approve}
          onSendBack={startSendBack}
        />
      ) : shown.length > 0 ? (
        <div className={SECTION_BOX} aria-busy={isPlaceholderData}>
          <ul className={CARD_GRID}>
            {shown.map((row) => (waitsForMe(row.id) && (!heldIds.has(row.id) || pill === 'pending') ? (
              <ApprovalCard
                key={row.id}
                row={row}
                heading={headingOf(row)}
                active={false}
                leaving={leavingIds.has(row.id)}
                showDepartment={false}
                showStore={false}
                showPeriod={false}
                showStage
                onOpen={setOpenId}
                onApprove={approve}
                onSendBack={startSendBack}
              />
            ) : <ResponseCard key={row.id} row={row} heading={headingOf(row)} state={stateNow(row.id)} onOpen={setOpenId} />))}
          </ul>
        </div>
      ) : !isPlaceholderData && <EmptyState icon={Inbox} title="Nothing here" description={NOTHING[pill]} />}

      {hasNextPage && (
        <Button variant="outline" size="sm" className="self-center pointer-coarse:h-11" isLoading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          Load more
        </Button>
      )}
      {!isPending && <RangeFooter days={days} loading={isPlaceholderData} onChange={setDays} />}

      <ReviewSheet row={openRow} draft={draft} onApprove={approveFromSheet} onSendBack={sendBack} onClose={closeSheet} />
      <ResponseSheet row={decidedRow} onClose={closeSheet} />
    </div>
  );
};

/** Every response one checklist got at a store, latest date first. The ones still waiting are decided right here. */
export const ChecklistResponses = () => {
  const { definitionId = '' } = useParams();
  const [params] = useSearchParams();
  const storeId = params.get('store') ?? '';
  // Each store starts afresh, so its list never shows under another store's name.
  return <StoreResponses key={entryKey({ definitionId, storeId })} definitionId={definitionId} storeId={storeId} />;
};
