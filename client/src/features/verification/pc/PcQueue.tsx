import { useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Building2, CalendarDays, Check, CheckCheck, LayoutGrid, SearchX, Table2 } from 'lucide-react';
import { Button, InlineError, TabSlide } from '../../../components';
import { setHeaderBack } from '../../../components/layout/headerBack';
import { useIsPhone } from '../../../lib/useMediaQuery';
import { useUrlText } from '../../../lib/useUrlText';
import { useOrgToday } from '../../checklist/useOrgToday';
import { PhoneCountPills } from '../../tasks/phone/PhoneCountPills';
import { PhoneEmpty } from '../../tasks/phone/PhoneEmpty';
import { PhoneListSection, PhoneListSkeleton } from '../../tasks/phone/PhoneListRow';
import { BottomAction } from '../../workPage/BottomAction';
import { ViewSwitch, type ViewOption } from '../../workPage/ViewSwitch';
import { WorkPage } from '../../workPage/WorkPage';
import { WorkToolbar } from '../../workPage/WorkToolbar';
import { ApprovalHistory } from '../ApprovalHistory';
import { responsesPath } from '../approvalBoard';
import type { SendBackPayload } from '../correctionItems';
import { approveAllAsk, filterWork, type QueueWork } from '../queue/queueWork';
import { useQueueWork } from '../queue/useQueueWork';
import { useTeamHeads } from '../queue/useTeamHeads';
import { NO_FILTERS, WorkFilter, filterCount } from '../queue/WorkFilter';
import { RangeFooter } from '../RangeFooter';
import { boardFor, checklistGroups, type ChecklistGroup, type RunWork } from '../review/checklistGroups';
import { ChecklistTable } from '../review/ChecklistTable';
import { useChecklistLayout, type ChecklistLayout } from '../review/useChecklistLayout';
import { useApprovalBoardQuery, useApprovalRange } from '../useApprovalBoard';
import { useCheckedTodayQuery } from '../useChecklistDecisions';
import { useNow, useQueueLookups } from '../useChecklistQueue';
import { useQueueParams, type QueueParams } from '../useQueueParams';
import { useWorkDecisions } from '../useWorkDecisions';
import type { QueueTab } from '../verificationModel';
import { ChecklistCard, ChecklistLine } from './ChecklistCards';
import { HeadNoticeRow } from './HeadNoticeRow';
import { headNotice, isHandIn, isOverDay, isRun, runSections, teamBoxes, type HandIn } from './pcQueue';
import { RunReviewPage } from './RunReviewPage';
import { RunSections } from './RunSections';
import { SectionTitle } from './SectionTitle';
import { TeamBoxes } from './TeamBoxes';
import { TeamWork } from './TeamWork';

const LAYOUTS: readonly ViewOption<ChecklistLayout>[] = [
  { value: 'list', label: 'Cards', icon: LayoutGrid },
  { value: 'table', label: 'Table', icon: Table2 },
];

const GROUPINGS: readonly ViewOption<QueueParams['by']>[] = [
  { value: 'checklist', label: 'By checklist', icon: LayoutGrid },
  { value: 'day', label: 'By day', icon: CalendarDays },
  { value: 'team', label: 'By team', icon: Building2 },
];

type Pill = 'all' | 'problems' | 'overDay';
const PILLS: readonly { key: Pill; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'problems', label: 'Needs a look' },
  { key: 'overDay', label: 'Over a day' },
];

const TABS: readonly QueueTab[] = ['all', 'checklists', 'tickets', 'delegations'];
const HAND_IN_TITLE: Record<Exclude<QueueTab, 'checklists'>, string> = { all: 'Tickets and delegations by team', tickets: 'Tickets by team', delegations: 'Delegations by team' };

/** The PC's queue: checklists as cards or a table, by day or by team, and the other finished work in one box per team. */
export const PcQueue = () => {
  const navigate = useNavigate();
  const { params, patch, stepOut } = useQueueParams();
  const isPhone = useIsPhone();
  const now = useNow();
  const today = useOrgToday();
  const lookups = useQueueLookups();
  const headNameOf = useTeamHeads(lookups);
  const queue = useQueueWork(lookups);
  const [days, setDays] = useApprovalRange();
  const board = useApprovalBoardQuery(days);
  const { data: checkedToday } = useCheckedTodayQuery();
  const { heldIds, approve, sendBack, approveAll, progressText } = useWorkDecisions();
  const [layout, setLayout] = useChecklistLayout();
  const [search, setSearch] = useUrlText(params.q, useCallback((q: string) => patch({ q }), [patch]));

  const { tab, withHead, teamPage } = params;
  // A checklist card counts every response, so what waits for a head is listed one by one.
  const by = withHead && params.by === 'checklist' ? 'day' : params.by;
  const waiting = useMemo(() => queue.work.filter((w) => !heldIds.has(w.id)), [queue.work, heldIds]);
  const offered = useMemo(() => waiting.filter((w) => w.withHead === withHead), [waiting, withHead]);
  const found = useMemo(() => filterWork(offered, params), [offered, params]);
  const notice = useMemo(() => headNotice(waiting, now), [waiting, now]);

  const foundRuns = useMemo(() => found.filter(isRun), [found]);
  const runs = useMemo(() => (params.overDay ? foundRuns.filter((w) => isOverDay(w, now)) : foundRuns), [foundRuns, params.overDay, now]);
  const handIns = useMemo(() => found.filter(isHandIn).filter((w) => tab === 'all' || (tab === 'tickets') === (w.kind === 'ticket')), [found, tab]);
  const boxes = useMemo(() => teamBoxes(handIns), [handIns]);

  const filters = filterCount(params);
  const filtered = filters > 0 || params.overDay || !!params.q.trim();
  const groups = useMemo(() => {
    const { waiting: first, others, allApproved } = checklistGroups(foundRuns, boardFor(board.data ?? [], foundRuns, params.q, filters > 0));
    return [...first, ...others, ...allApproved];
  }, [foundRuns, board.data, params.q, filters]);
  const sections = useMemo(() => (by === 'checklist' ? [] : runSections(runs, by, params.sort, today)), [runs, by, params.sort, today]);
  const pillCounts = useMemo(() => {
    const all = filterWork(offered.filter(isRun), { ...params, problems: false });
    return { all: all.length, problems: all.filter((w) => w.problems > 0).length, overDay: all.filter((w) => isOverDay(w, now)).length };
  }, [offered, params, now]);

  const record = params.open ? waiting.filter(isRun).find((w) => w.id === params.open) : undefined;
  // On a phone the open checklist is a page over the list that Back closes by itself.
  const closeRecord = useCallback(() => (isPhone ? patch : stepOut)({ open: null }), [isPhone, patch, stepOut]);
  const leaveTeam = useCallback(() => stepOut({ teamPage: null }), [stepOut]);
  const teamName = teamPage && (boxes.find((b) => b.teamId === teamPage)?.team ?? queue.names.team(teamPage));
  const recordOnPage = !!record && !isPhone;
  useEffect(() => {
    if (recordOnPage) setHeaderBack({ label: 'Back to list', onBack: closeRecord });
    else if (teamName) setHeaderBack({ label: 'Back to the queue', onBack: leaveTeam, title: teamName });
    return () => setHeaderBack(null);
  }, [recordOnPage, teamName, closeRecord, leaveTeam]);

  const openRun = (work: RunWork) => patch({ open: work.id }, { step: !isPhone && !record });
  const decideApprove = (work: QueueWork, remarks?: Parameters<typeof approve>[1]) => { if (record) closeRecord(); approve(work, remarks); };
  const decideSendBack = (work: QueueWork, payload: SendBackPayload) => { if (record) closeRecord(); sendBack(work, payload); };
  const openGroup = (group: ChecklistGroup) => void navigate(responsesPath(group, days));

  const review = record && (
    <RunReviewPage
      key={record.id}
      work={record}
      fromPerson={waiting.filter(isRun).filter((w) => w.withHead === record.withHead && w.person === record.person)}
      now={now}
      onOpen={openRun}
      onApprove={decideApprove}
      onSendBack={decideSendBack}
      onLeave={closeRecord}
    />
  );
  if (recordOnPage) return <WorkPage title="Verification queue">{review}</WorkPage>;

  const showRuns = tab === 'all' || tab === 'checklists';
  const atOnce = showRuns && !teamPage && !withHead ? runs : [];
  const approveLabel = progressText ?? `Approve all ${atOnce.length}`;
  const approveShown = () => void approveAll(atOnce, approveAllAsk(atOnce, 'checklist'));
  const approveReady = (ready: readonly RunWork[]) => void approveAll(ready, approveAllAsk(ready, 'checklist'));
  const approvePicked = (work: readonly HandIn[]) => void approveAll(work, approveAllAsk(work));

  const allRuns = queue.work.filter((w) => isRun(w) && !w.withHead);
  const held = allRuns.filter((w) => heldIds.has(w.id)).length;
  const checked = checkedToday === undefined ? null : checkedToday + held;
  const checkedOf = checked === null || checked + allRuns.length - held === 0 ? null : `${checked} of ${checked + allRuns.length - held} checked`;

  const countOf = (kind?: QueueWork['kind']) => (isPhone || queue.isPending ? undefined : kind ? found.filter((w) => w.kind === kind).length : found.length);
  const scope = {
    value: tab,
    onChange: (next: QueueTab) => patch({ tab: next, teamPage: null, overDay: false }),
    tabs: [
      { value: 'all' as const, label: 'All', count: countOf() },
      { value: 'checklists' as const, label: 'Checklists', count: countOf('checklist') },
      { value: 'tickets' as const, label: 'Tickets', count: countOf('ticket') },
      { value: 'delegations' as const, label: 'Delegations', count: countOf('delegation') },
    ],
  };

  const pill: Pill | null = params.overDay ? 'overDay' : params.problems ? 'problems' : 'all';
  const showPills = tab === 'checklists' && by !== 'checklist';
  const grouping = (
    <ViewSwitch
      label="Group the checklists"
      options={withHead ? GROUPINGS.filter(({ value }) => value !== 'checklist') : GROUPINGS}
      value={by}
      onPick={(next) => patch(next === 'checklist' ? { by: next, problems: false, overDay: false } : { by: next })}
      className="max-sm:w-full"
    />
  );
  const loading = queue.isPending || (showRuns && by === 'checklist' && board.isPending);
  const failed = queue.failed || (board.isError && !board.data);
  const nothingWaiting = !loading && !failed && (showRuns ? runs.length === 0 && (by !== 'checklist' || groups.length === 0) : true) && handIns.length === 0;

  const checklists = showRuns && !loading && (by === 'checklist' ? groups.length > 0 : runs.length > 0 || showPills) && (
    <>
      {isPhone ? grouping : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {showPills
            ? <PhoneCountPills fit label="Show checklists" items={PILLS} counts={pillCounts} countsReady active={pill} onPick={(key) => patch({ problems: key === 'problems', overDay: key === 'overDay' })} />
            : <SectionTitle title="Checklists" count={by === 'checklist' ? groups.length : runs.length} />}
          <div className="flex items-center gap-2">
            {by === 'checklist' && <ViewSwitch iconOnly label="Lay out the checklists" options={LAYOUTS} value={layout} onPick={setLayout} />}
            {grouping}
          </div>
        </div>
      )}
      {by !== 'checklist' ? (
        <RunSections sections={sections} now={now} busy={!!progressText} onOpen={openRun} onApprove={decideApprove} onSendBack={decideSendBack} onApproveReady={approveReady} />
      ) : (
        <div className="flex flex-col gap-2" aria-busy={board.isPlaceholderData}>
          {isPhone ? (
            <PhoneListSection title="Checklists" count={groups.length}>{groups.map((group) => <ChecklistLine key={group.key} group={group} onOpen={openGroup} />)}</PhoneListSection>
          ) : layout === 'table' ? <ChecklistTable groups={groups} now={now} onOpen={openGroup} /> : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{groups.map((group) => <ChecklistCard key={group.key} group={group} now={now} onOpen={openGroup} />)}</ul>
          )}
          <RangeFooter days={days} loading={board.isPlaceholderData} onChange={setDays} />
        </div>
      )}
    </>
  );

  return (
    <WorkPage title="Verification queue">
      {!(isPhone && teamPage) && (
        <WorkToolbar
          scope={scope}
          before={checkedOf && (
            <p role="status" className="flex items-center gap-1.5 text-sm font-display font-medium whitespace-nowrap tabular-nums text-text-secondary max-lg:hidden">
              <CheckCheck size={16} aria-hidden="true" className="text-success" />
              {checkedOf}
            </p>
          )}
          search={{ value: search, onChange: setSearch, label: 'Search by name, person, team or store', placeholder: 'Search' }}
          actions={<WorkFilter params={params} patch={patch} work={offered} lookups={lookups} shown={found.length} />}
          primary={atOnce.length > 0 ? { label: approveLabel, icon: Check, onClick: approveShown, disabled: !!progressText } : undefined}
        />
      )}

      {teamPage ? (queue.isPending ? <PhoneListSkeleton label="Loading the team's work" /> : (
        <TeamWork
          key={teamPage}
          name={teamName ?? ''}
          box={boxes.find((b) => b.teamId === teamPage)}
          now={now}
          progressText={progressText}
          onApprove={decideApprove}
          onSendBack={decideSendBack}
          onApproveAll={approvePicked}
          onLeave={leaveTeam}
        />
      )) : (
        <TabSlide at={TABS.indexOf(tab)} className="flex flex-col gap-4">
          {failed && <InlineError message="We couldn't load everything. Check your connection and try again." onRetry={() => { queue.refetch(); if (board.isError) void board.refetch(); }} />}
          {isPhone && showPills && !loading && (
            <PhoneCountPills fit label="Show checklists" items={PILLS} counts={pillCounts} countsReady active={pill} onPick={(key) => patch({ problems: key === 'problems', overDay: key === 'overDay' })} />
          )}
          {notice && !(isPhone && showPills && !withHead) && (
            <HeadNoticeRow notice={notice} headName={headNameOf(notice.teamId)} showing={withHead} onToggle={() => (withHead ? stepOut({ withHead: false }) : patch({ withHead: true, tab: 'all', overDay: false }, { step: true }))} />
          )}
          {loading && <PhoneListSkeleton label="Loading the queue" />}
          {checklists}
          {nothingWaiting && (filtered ? (
            <PhoneEmpty icon={SearchX} title="Nothing matches" text="Try another name, or clear the filter.">
              <Button variant="outline" size="sm" className="mt-3" onClick={() => patch({ ...NO_FILTERS, q: '', overDay: false })}>Clear</Button>
            </PhoneEmpty>
          ) : <PhoneEmpty icon={Check} tone="done" title="All checked" text="Finished work will show here for you to check." />)}
          {tab !== 'checklists' && boxes.length > 0 && (
            <TeamBoxes title={HAND_IN_TITLE[tab]} count={handIns.length} boxes={boxes} now={now} onOpen={({ teamId }) => patch({ teamPage: teamId }, { step: true })} />
          )}
          {queue.hasMore && <Button variant="outline" size="sm" className="self-center" isLoading={queue.isLoadingMore} onClick={queue.loadMore}>Load more</Button>}
          {showRuns && !withHead && !filtered && <ApprovalHistory waitingIds={new Set(waiting.map((w) => w.id))} />}
        </TabSlide>
      )}

      {isPhone && atOnce.length > 0 && (
        <BottomAction note={checkedOf ? `${checkedOf} today` : undefined}>
          <Button size="lg" className="w-full font-display" disabled={!!progressText} onClick={approveShown}>{approveLabel}</Button>
        </BottomAction>
      )}
      {review}
    </WorkPage>
  );
};
