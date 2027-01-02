import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, SearchX } from 'lucide-react';
import { Button, InlineError, TabSlide } from '../../components';
import { setHeaderBack } from '../../components/layout/headerBack';
import { useAuth } from '../../context/AuthContext';
import { useIsPhone } from '../../lib/useMediaQuery';
import { useUrlText } from '../../lib/useUrlText';
import { useOrgToday } from '../checklist/useOrgToday';
import { PhoneEmpty } from '../tasks/phone/PhoneEmpty';
import { PhoneListRow, PhoneListSection, PhoneListSkeleton } from '../tasks/phone/PhoneListRow';
import { BottomAction } from '../workPage/BottomAction';
import { RoundIcon, useDetailBeside } from '../workPage/RecordDetail';
import { useOpenRecord } from '../workPage/useOpenRecord';
import { WORK_KIND } from '../workPage/workKinds';
import { SplitView, WorkPage } from '../workPage/WorkPage';
import { WorkToolbar } from '../workPage/WorkToolbar';
import { ApprovalHistory } from './ApprovalHistory';
import { PcQueue } from './pc/PcQueue';
import { HandInDetail } from './queue/HandInDetail';
import { Lately } from './queue/Lately';
import { approveAllAsk, filterWork, groupByTeam, waitingWithHeads, type QueueWork, type QueueWorkKind } from './queue/queueWork';
import { useQueueWork } from './queue/useQueueWork';
import { useTeamHeads } from './queue/useTeamHeads';
import { NO_FILTERS, WorkFilter, filterCount } from './queue/WorkFilter';
import { WithHeads } from './queue/WithHeads';
import { WorkRow } from './queue/WorkRow';
import { RunDetail } from './review/RunDetail';
import { ShortcutsHelp } from './ShortcutsHelp';
import { useNow, useQueueLookups } from './useChecklistQueue';
import { useQueueParams } from './useQueueParams';
import { useQueueShortcuts } from './useQueueShortcuts';
import { useWorkDecisions } from './useWorkDecisions';
import { DAY_MS, formatWaiting, type QueueTab } from './verificationModel';

interface KindTab {
  tab: Exclude<QueueTab, 'all'>;
  kind: QueueWorkKind;
  noun: string;
}

const KIND_TABS: readonly KindTab[] = [
  { tab: 'checklists', kind: 'checklist', noun: 'checklist' },
  { tab: 'tickets', kind: 'ticket', noun: 'ticket' },
  { tab: 'delegations', kind: 'delegation', noun: 'delegation' },
];
const TABS: readonly QueueTab[] = ['all', ...KIND_TABS.map(({ tab }) => tab)];

const sinceText = (oldest: number, now: number) => (now - oldest < DAY_MS ? 'since today' : `oldest ${formatWaiting(oldest, now)}`);

const isFullScore = (work: QueueWork) => work.kind === 'checklist' && work.row.risk.clean;

/** Every approval and send-back so far, a page of its own behind "See all". */
const DecidedPage = ({ waitingIds, onLeave }: { waitingIds: ReadonlySet<string>; onLeave: () => void }) => {
  useEffect(() => {
    setHeaderBack({ label: 'Back to the queue', onBack: onLeave });
    return () => setHeaderBack(null);
  }, [onLeave]);
  return (
    <div className="flex w-full flex-col gap-3">
      <Button variant="outline" size="sm" className="self-start max-md:hidden" onClick={onLeave}>
        <ArrowLeft aria-hidden="true" />
        Back to the queue
      </Button>
      <ApprovalHistory waitingIds={waitingIds} />
    </div>
  );
};

/** Everything finished that waits for the last check. A PC has a layout of their own. */
export const VerificationQueue = () => (useAuth().user?.role === 'PC' ? <PcQueue /> : <WorkQueue />);

const WorkQueue = () => {
  const { user } = useAuth();
  const { params, patch, stepOut } = useQueueParams();
  const isPhone = useIsPhone();
  const beside = useDetailBeside();
  const now = useNow();
  const today = useOrgToday();
  const lookups = useQueueLookups();
  const headNameOf = useTeamHeads(lookups);
  const queue = useQueueWork(lookups);
  const { heldIds, approve, sendBack, approveAll, progressText } = useWorkDecisions();
  const [search, setSearch] = useUrlText(params.q, useCallback((q: string) => patch({ q }), [patch]));
  const [helpOpen, setHelpOpen] = useState(false);
  const [sendBackRequest, setSendBackRequest] = useState(0);

  const { tab, withHead } = params;
  const kindTab = KIND_TABS.find((k) => k.tab === tab);
  const waiting = useMemo(() => queue.work.filter((w) => !heldIds.has(w.id)), [queue.work, heldIds]);
  const offered = useMemo(() => waiting.filter((w) => w.withHead === withHead), [waiting, withHead]);
  const found = useMemo(() => filterWork(offered, params), [offered, params]);
  const groups = useMemo(() => groupByTeam(kindTab ? found.filter((w) => w.kind === kindTab.kind) : found), [found, kindTab]);
  const shown = useMemo(() => groups.flatMap((group) => group.work), [groups]);
  const heads = useMemo(() => waitingWithHeads(waiting, now), [waiting, now]);

  const filtered = filterCount(params) > 0 || !!params.q.trim();
  const overview = isPhone && !kindTab && !filtered && !withHead;
  const { record, selectedId, open, close, step, leave } = useOpenRecord(shown, params.open);

  const decideApprove = (work: QueueWork, remarks?: Parameters<typeof approve>[1]) => { leave(); approve(work, remarks); };
  const decideSendBack = (work: QueueWork, payload: Parameters<typeof sendBack>[1]) => { leave(); sendBack(work, payload); };

  useQueueShortcuts({
    enabled: beside && params.view === 'waiting',
    sheetOpen: false,
    onNext: () => step(1),
    onPrevious: () => step(-1),
    onApprove: () => { if (record) decideApprove(record); },
    onSendBack: () => setSendBackRequest((n) => n + 1),
    onOpen: () => {},
    onClose: close,
    onHelp: () => setHelpOpen(true),
  });

  const showDecided = useCallback(() => patch({ view: 'decided' }, { step: true }), [patch]);
  const showWaiting = useCallback(() => stepOut({ view: 'waiting' }), [stepOut]);
  if (params.view === 'decided') return <DecidedPage waitingIds={new Set(waiting.map((w) => w.id))} onLeave={showWaiting} />;

  // An Approval Manager only has the full scores in one go. An admin may take everything.
  const takesAll = user?.role === 'ADMIN';
  const atOnce = withHead ? [] : takesAll ? shown : shown.filter(isFullScore);
  const approveLabel = progressText ?? (takesAll ? `Approve all ${atOnce.length}` : `Approve ${atOnce.length} full ${atOnce.length === 1 ? 'score' : 'scores'}`);
  const approveShown = () => void approveAll(atOnce, approveAllAsk(atOnce, kindTab?.noun));

  const countOf = (kind?: QueueWorkKind) => (queue.isPending ? undefined : kind ? found.filter((w) => w.kind === kind).length : found.length);
  const scope = {
    value: tab,
    onChange: (next: QueueTab) => patch({ tab: next, open: null }),
    tabs: [
      { value: 'all' as const, label: 'All', count: countOf() },
      ...KIND_TABS.map((k) => ({ value: k.tab, label: WORK_KIND[k.kind].label, count: countOf(k.kind) })),
    ].map(({ count, ...rest }) => (isPhone ? rest : { ...rest, count })),
  };

  const withHeads = !kindTab && !withHead && (
    <WithHeads heads={heads} nameOf={headNameOf} onOpen={(team) => patch({ withHead: true, team, open: null }, { step: true })} />
  );
  const lately = !kindTab && !withHead && !filtered && user?.role !== 'APPROVAL_MANAGER' && <Lately today={today} now={now} onSeeAll={showDecided} />;

  const ready = (
    <PhoneListSection title="Ready for you" count={found.length}>
      {KIND_TABS.map(({ tab: to, kind }) => {
        const ofKind = found.filter((w) => w.kind === kind);
        if (ofKind.length === 0) return null;
        const { label, icon, tone } = WORK_KIND[kind];
        const show = () => patch({ tab: to, open: null });
        return (
          <PhoneListRow key={kind} id={kind} title={label} avatar={<RoundIcon icon={icon} tone={tone} />} onOpen={show} action={{ label: 'Review', onClick: show }}>
            <span>{ofKind.length} waiting · {sinceText(Math.min(...ofKind.map((w) => w.since)), now)}</span>
          </PhoneListRow>
        );
      })}
    </PhoneListSection>
  );

  const detail = record && (record.kind === 'checklist' ? (
    <RunDetail
      key={record.id}
      row={record.row}
      now={now}
      sendBackRequest={sendBackRequest}
      decision={{
        onApprove: (_, remarks) => decideApprove(record, remarks),
        onSendBack: (_, payload) => decideSendBack(record, payload),
      }}
      onLeave={close}
    />
  ) : (
    <HandInDetail
      key={record.id}
      work={record}
      names={queue.names}
      now={now}
      sendBackRequest={sendBackRequest}
      onApprove={() => decideApprove(record)}
      onSendBack={(payload) => decideSendBack(record, payload)}
      onLeave={close}
    />
  ));

  return (
    <WorkPage title="Verification queue">
      <WorkToolbar
        scope={scope}
        search={{ value: search, onChange: setSearch, label: 'Search by name, person, team or store', placeholder: 'Search' }}
        actions={<WorkFilter params={params} patch={patch} work={offered} lookups={lookups} shown={shown.length} />}
        primary={atOnce.length > 0 ? { label: approveLabel, icon: Check, onClick: approveShown, disabled: !!progressText } : undefined}
      />

      <SplitView sideWidth="wide" side={<>{detail}{beside && withHeads}</>}>
        <TabSlide at={TABS.indexOf(tab)} className="flex flex-col gap-4">
          {withHead && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-text-muted">These wait for the team head first.</p>
              <Button variant="outline" size="sm" onClick={() => stepOut({ withHead: false, team: null, open: null })}>Back to what is ready</Button>
            </div>
          )}
          {queue.failed && <InlineError message="We couldn't load everything. Check your connection and try again." onRetry={queue.refetch} />}
          {queue.isPending ? <PhoneListSkeleton label="Loading the queue" /> : shown.length === 0 && !queue.failed ? (filtered ? (
            <PhoneEmpty icon={SearchX} title="Nothing matches" text="Try another name, or clear the filter.">
              <Button variant="outline" size="sm" className="mt-3" onClick={() => patch({ ...NO_FILTERS, q: '' })}>Clear</Button>
            </PhoneEmpty>
          ) : (
            <PhoneEmpty icon={Check} tone="done" title="All checked" text="Finished work will show here for you to check." />
          )) : overview ? ready : groups.map(({ key, title, work }) => (
            <PhoneListSection key={key} title={title} count={work.length}>
              {work.map((w) => <WorkRow key={w.id} work={w} now={now} mixed={!kindTab} selected={w.id === selectedId} onOpen={open} />)}
            </PhoneListSection>
          ))}
          {queue.hasMore && !overview && (
            <Button variant="outline" size="sm" className="self-center" isLoading={queue.isLoadingMore} onClick={queue.loadMore}>Load more</Button>
          )}
          {!beside && withHeads}
          {lately}
        </TabSlide>
      </SplitView>

      {isPhone && kindTab && atOnce.length > 0 && (
        <BottomAction><Button size="lg" className="w-full font-display" disabled={!!progressText} onClick={approveShown}>{approveLabel}</Button></BottomAction>
      )}
      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
    </WorkPage>
  );
};
