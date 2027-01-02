import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, FileDown, Inbox } from 'lucide-react';
import { Button, InlineError } from '../../components';
import { setHeaderBack } from '../../components/layout/headerBack';
import type { ApprovalBoardEntry, ApprovalResponse, ApprovalResponseStatus } from '../../api/checklistInstances';
import { useAuth } from '../../context/AuthContext';
import { clockText, dayFromKey, dayText } from '../../lib/dayText';
import { useGoBack } from '../../lib/historyBack';
import { useIsPhone } from '../../lib/useMediaQuery';
import { entryKey } from '../checklist/storeBoard/groupStores';
import { StoreSwitch } from '../checklist/storeBoard/StoreSwitch';
import { dayReportPath } from '../reports/submissions/dayReport';
import { PhoneCountPills } from '../tasks/phone/PhoneCountPills';
import { PhoneEmpty } from '../tasks/phone/PhoneEmpty';
import { PhoneListSection, PhoneListSkeleton } from '../tasks/phone/PhoneListRow';
import { useOpenRecord } from '../workPage/useOpenRecord';
import { SplitView, WorkPage } from '../workPage/WorkPage';
import { ToolbarButton, WorkToolbar } from '../workPage/WorkToolbar';
import { countsAfter, responsesPath } from './approvalBoard';
import { seesMissedRuns } from './missedRuns';
import { runWork } from './queue/queueWork';
import { RangeFooter } from './RangeFooter';
import { responseStateOf } from './responseState';
import { RunDetail } from './review/RunDetail';
import { RunRow, sentText } from './review/RunRow';
import type { RunStatus } from './review/runStatus';
import { useApprovalRange, useApprovalResponsesQuery, useBoardGroup } from './useApprovalBoard';
import { useChecklistRows, useNow, useQueueLookups } from './useChecklistQueue';
import { useWorkDecisions } from './useWorkDecisions';
import type { ChecklistRow } from './verificationModel';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

type StatusPill = 'all' | ApprovalResponseStatus;

const NO_RESPONSES: ApprovalResponse[] = [];

const NOTHING: Record<StatusPill, string> = {
  all: 'No responses came in for this checklist.',
  pending: 'Nothing here is waiting for approval.',
  approved: 'Nothing has been approved here.',
  sent_back: 'Nothing has been sent back here.',
  missed: 'Nothing was missed here.',
};

const PILLS: readonly { key: StatusPill; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'sent_back', label: 'Sent back' },
];
const MISSED_PILL = { key: 'missed' as const, label: 'Missed' };

interface StatusSection {
  title: string;
  statuses: readonly RunStatus[];
  /** The count of all of them, where the server gives one. */
  count?: Exclude<StatusPill, 'all'> | 'mine' | 'with_others';
  /** The pill that lists it, where that is not the one its count is under. */
  pill?: StatusPill;
}

const SECTIONS: readonly StatusSection[] = [
  { title: 'Needs your decision', statuses: ['waiting'], count: 'mine', pill: 'pending' },
  { title: 'Sent back', statuses: ['sent_back'], count: 'sent_back' },
  { title: 'With someone else', statuses: ['with_head', 'with_pc'], count: 'with_others', pill: 'pending' },
  { title: 'Approved', statuses: ['approved', 'submitted'], count: 'approved' },
  { title: 'Missed', statuses: ['missed'], count: 'missed' },
];

const isStatus = (value: string | null): value is ApprovalResponseStatus => value === 'pending' || value === 'approved' || value === 'sent_back' || value === 'missed';

/** "6:00 pm today" or "2:00 pm on Sat 2 Jan" */
const fixByText = (at: string, now: number): string => {
  const day = new Date(at);
  return `${clockText(day)} ${day.toDateString() === new Date(now).toDateString() ? 'today' : `on ${dayText(day)}`}`;
};

const lineOf = (row: ChecklistRow, status: RunStatus, now: number): string => {
  if (status === 'waiting') return sentText(row, now);
  const day = row.multiDay ? row.periodText : dayText(dayFromKey(row.dayKey));
  const { sentBackFixBy } = row.instance;
  return status === 'sent_back' && sentBackFixBy ? `${day} · fix by ${fixByText(sentBackFixBy, now)}` : day;
};

interface StoreResponsesProps {
  definitionId: string;
  storeId: string;
}

const StoreResponses = ({ definitionId, storeId }: StoreResponsesProps) => {
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const wanted = params.get('status');
  const pill: StatusPill = isStatus(wanted) ? wanted : 'all';
  const [days, setDays] = useApprovalRange();
  const seesMissed = seesMissedRuns(useAuth().user?.role);
  const goBack = useGoBack('/checklists/approvals');
  const [search, setSearch] = useKeptOnBack('search', '');
  const [searching, setSearching] = useKeptOnBack('searching', false);

  const { data, isPending, isError, isPlaceholderData, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useApprovalResponsesQuery(definitionId, storeId, days, pill === 'all' ? undefined : pill);
  const { entry: known, stores } = useBoardGroup(definitionId, storeId, days);
  const responses = useMemo(() => data?.pages.flatMap((page) => page.data) ?? NO_RESPONSES, [data]);
  const meta = data?.pages[0]?.meta;
  const checklist = meta?.checklist ?? known;
  const name = checklist?.name ?? 'Responses';
  const rows = useChecklistRows(responses, useQueueLookups());

  const { heldIds, approve, sendBack } = useWorkDecisions();
  const [sentBackIds, setSentBackIds] = useState<ReadonlySet<string>>(() => new Set());

  /** Where a response stands, counting a decision made here that is still being saved. */
  const statusOf = useCallback((row: ChecklistRow): RunStatus => {
    if (!row.instance.canDecide) return responseStateOf(row.instance);
    if (!heldIds.has(row.id)) return 'waiting';
    return sentBackIds.has(row.id) ? 'sent_back' : 'approved';
  }, [heldIds, sentBackIds]);

  const sections = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const found = needle ? rows.filter((row) => row.haystack.includes(needle)) : rows;
    return SECTIONS
      .filter((section) => pill === 'all' || (section.pill ?? section.count) === pill)
      .map((section) => ({ ...section, rows: found.filter((row) => section.statuses.includes(statusOf(row))) }))
      .filter((section) => section.rows.length > 0);
  }, [rows, search, pill, statusOf]);
  const shown = useMemo(() => sections.flatMap((section) => section.rows), [sections]);
  const { record, selectedId, open, close, leave } = useOpenRecord(shown);
  const status = record && statusOf(record);

  const counts = useMemo(() => {
    const saved = meta?.counts ?? known;
    const decided = rows.filter((row) => row.instance.canDecide && heldIds.has(row.id)).map(statusOf);
    const after = countsAfter({ total: saved?.total ?? 0, pending: saved?.pending ?? 0, withOthers: saved?.withOthers ?? 0, approved: saved?.approved ?? 0, sentBack: saved?.sentBack ?? 0 }, decided);
    return { all: after.total, pending: after.pending + after.withOthers, mine: after.pending, with_others: after.withOthers, approved: after.approved, sent_back: after.sentBack, missed: meta?.counts.missed ?? 0 };
  }, [meta, known, rows, heldIds, statusOf]);

  const decide = (row: ChecklistRow, back: boolean) => {
    leave();
    setSentBackIds((prev) => {
      const next = new Set(prev);
      if (back) next.add(row.id);
      else next.delete(row.id);
      return next;
    });
  };

  const pickPill = (next: StatusPill) => setParams((prev) => {
    const nextParams = new URLSearchParams(prev);
    if (next === 'all') nextParams.delete('status');
    else nextParams.set('status', next);
    return nextParams;
  }, { replace: true });

  const openStore = (store: ApprovalBoardEntry) => {
    void navigate(`${responsesPath(store, days)}${pill === 'all' ? '' : `&status=${pill}`}`, { replace: true });
  };

  useEffect(() => {
    setHeaderBack({ label: 'Back', onBack: goBack, title: name, onSearch: () => setSearching((was) => !was) });
    return () => setHeaderBack(null);
  }, [goBack, name, setSearching]);

  const hasResponses = counts.all > 0;
  const openPdf = () => void navigate(dayReportPath({ definitionId, storeId }));
  const searchBox = { value: search, onChange: setSearch, label: 'Search by person', placeholder: 'Search people' };
  const pills = <PhoneCountPills fit={isPhone} label="Show responses" items={seesMissed ? [...PILLS, MISSED_PILL] : PILLS} counts={counts} countsReady={!!meta || !!known} active={pill} onPick={pickPill} />;

  return (
    <WorkPage title={name}>
      {isPhone ? searching && <WorkToolbar search={searchBox} /> : (
        <WorkToolbar
          lead={(
            <div className="flex min-w-0 items-center gap-2">
              <Button variant="ghost" size="sm" className="-ml-2 shrink-0" onClick={goBack}>
                <ArrowLeft aria-hidden="true" />
                Back
              </Button>
              <h2 className="truncate text-base font-display font-semibold text-text">{name}</h2>
            </div>
          )}
          search={searchBox}
          actions={hasResponses && <ToolbarButton label="PDF with answers and photos, day by day" text="PDF" icon={FileDown} onClick={openPdf} />}
        />
      )}

      <SplitView
        sideWidth="wide"
        side={record && status && (
          <RunDetail
            key={record.id}
            row={record}
            status={status}
            now={now}
            decision={status === 'waiting' ? {
              onApprove: (row, remarks) => { decide(row, false); approve(runWork(row, false), remarks); },
              onSendBack: (row, payload) => { decide(row, true); sendBack(runWork(row, false), payload); },
            } : undefined}
            onLeave={close}
          />
        )}
      >
        {stores && stores.length > 1 && <StoreSwitch stores={stores} value={entryKey({ definitionId, storeId })} onPick={openStore} />}
        {pills}
        {isPhone && hasResponses && (
          <Button variant="ghost" size="sm" className="-my-1 self-end pointer-coarse:h-11" onClick={openPdf}>
            <FileDown aria-hidden="true" />
            PDF with photos, day by day
          </Button>
        )}
        {isPending && storeId ? <PhoneListSkeleton label="Loading responses" /> : isError && !data ? (
          <InlineError message="We couldn't load the responses. Check your connection and try again." onRetry={() => void refetch()} />
        ) : shown.length === 0 && !isPlaceholderData ? (
          <PhoneEmpty icon={Inbox} title={search ? 'Nobody matches' : 'Nothing here'} text={search ? 'Try another name.' : NOTHING[pill]} />
        ) : sections.map(({ title, rows: inSection, count }) => (
          <PhoneListSection key={title} title={title} count={search || !count ? inSection.length : counts[count]}>
            {inSection.map((row) => {
              const rowStatus = statusOf(row);
              return <RunRow key={row.id} row={row} title="person" line={lineOf(row, rowStatus, now)} status={rowStatus} selected={row.id === selectedId} onOpen={open} />;
            })}
          </PhoneListSection>
        ))}
        {hasNextPage && (
          <Button variant="outline" size="sm" className="self-center pointer-coarse:h-11" isLoading={isFetchingNextPage} onClick={() => void fetchNextPage()}>Load more</Button>
        )}
        {!isPending && <RangeFooter days={days} loading={isPlaceholderData} onChange={setDays} />}
      </SplitView>
    </WorkPage>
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
