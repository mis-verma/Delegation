import { Fragment, useMemo, useState } from 'react';
import { CalendarOff, Plus, Search } from 'lucide-react';
import { LEAVE_RECORDER_ROLES } from '../../api/auth';
import type { LeaveEntry } from '../../api/leave';
import { leaveApi } from '../../api/leave';
import { Button, Fab, HodLateBanner, InlineError, TabSlide, useConfirm } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { countHodLate } from '../../lib/hodLate';
import { useSharedNow } from '../../lib/useSharedNow';
import { useOrgToday } from '../checklist/useOrgToday';
import { useIsReadOnlyViewer } from '../owner/useReadOnlyViewer';
import { PhoneCountPills } from '../tasks/phone/PhoneCountPills';
import { PhoneEmpty } from '../tasks/phone/PhoneEmpty';
import { PhoneListSection, PhoneListSkeleton } from '../tasks/phone/PhoneListRow';
import { useDeferredDecisions } from '../verification/useDeferredDecisions';
import { FilterButton } from '../workPage/FilterButton';
import { FormPick, FormRows } from '../workPage/form/FormFields';
import type { PageTabsProps } from '../workPage/UnderlineTabs';
import { useDetailBeside } from '../workPage/RecordDetail';
import { useOpenRecord } from '../workPage/useOpenRecord';
import { SplitView, WorkPage } from '../workPage/WorkPage';
import { WorkToolbar } from '../workPage/WorkToolbar';
import { AwayWeek } from './AwayWeek';
import { useLeaveQuery, useRefreshAfterLeave, useRejectLeaveMutation, useRemoveLeaveMutation, useStoreManagers } from './hook';
import { LeaveDetail, type LeaveActions } from './LeaveDetail';
import { LeaveForm } from './LeaveForm';
import { LeaveRow } from './LeaveRow';
import { RejectLeave } from './RejectLeave';
import { PHASE_LABEL, STATUS_FILTERS, hodWaitOfLeave, isAwaitingDecision, removeCopy, type LeaveGroupKey } from './leaveDisplay';
import { useLeaveList, type LeaveGroup } from './useLeaveList';

const GROUP_TITLE: Record<LeaveGroupKey, string> = { decide: 'Needs your decision', mine: 'Your requests', waiting: 'Waiting for an answer', ...PHASE_LABEL };
const OWN_GROUP_TITLE: Partial<Record<LeaveGroupKey, string>> = { mine: 'Your leave', now: 'Team away now', coming: 'Team away soon' };
const PHASE_OPTIONS = Object.entries(PHASE_LABEL).map(([value, label]) => ({ value, label }));
const PAST_SHOWN = 5;
const NO_LEAVE: LeaveEntry[] = [];
const AFTER_WEEK: ReadonlySet<LeaveGroupKey> = new Set(['coming', 'recent']);

const joinAway = (groups: LeaveGroup[]): LeaveGroup[] => {
  const coming = groups.find((g) => g.key === 'coming');
  if (!coming) return groups;
  const away = groups.find((g) => g.key === 'now');
  const joined: LeaveGroup = { key: 'now', entries: [...(away?.entries ?? []), ...coming.entries] };
  return groups.filter((g) => g !== away).map((g) => (g === coming ? joined : g));
};

export const LeavePage = ({ scope }: { scope: PageTabsProps<'leave' | 'holidays'> }) => {
  const confirm = useConfirm();
  const today = useOrgToday();
  const now = useSharedNow();
  const { user } = useAuth();
  const isViewer = useIsReadOnlyViewer();
  const { managedStoreIds } = useStoreManagers();
  const readOnly = isViewer || user?.role === 'OWNER';
  const seesTeam = readOnly || (!!user && (LEAVE_RECORDER_ROLES.includes(user.role) || managedStoreIds.length > 0));
  const createLabel = seesTeam ? 'Add leave' : 'Ask for leave';

  const { data = NO_LEAVE, isPending, isError, refetch } = useLeaveQuery();
  const refresh = useRefreshAfterLeave();
  const { mutate: removeLeave } = useRemoveLeaveMutation();
  const { mutate: reject, isPending: rejectPending } = useRejectLeaveMutation();
  // Approving waits a few seconds before it is sent, so it can be undone. The server has no way back from it.
  const { heldIds, schedule } = useDeferredDecisions({ afterSaved: refresh });
  const all = useMemo(() => (heldIds.size ? data.filter((e) => !heldIds.has(e.id)) : data), [data, heldIds]);

  const list = useLeaveList(all, today, !seesTeam);
  const [showForm, setShowForm] = useState(false);
  const [rejecting, setRejecting] = useState<LeaveEntry | null>(null);
  const [allPast, setAllPast] = useState(false);

  const beside = useDetailBeside();
  const groups = (beside ? joinAway(list.groups) : list.groups).map(({ key, entries }) => ({
    key,
    title: (beside && key === 'now' && 'Away now and coming up') || (!seesTeam && OWN_GROUP_TITLE[key]) || GROUP_TITLE[key],
    total: entries.length,
    entries: key === 'recent' && !allPast ? entries.slice(0, PAST_SHOWN) : entries,
  }));
  // On a phone the week sits in the list, after those who are away now.
  const afterWeek = groups.findIndex((g) => AFTER_WEEK.has(g.key));
  const { record, selectedId, open, close } = useOpenRecord(groups.flatMap((g) => g.entries));
  const hodLate = useMemo(() => countHodLate(all.map((e) => hodWaitOfLeave(e, now))), [all, now]);

  const approve = (entry: LeaveEntry) => {
    close();
    schedule({ id: entry.id, verb: 'Approved', label: entry.userName, run: (options) => leaveApi.approve(entry.id, options) });
  };

  const remove = async (entry: LeaveEntry) => {
    const { title, description, confirmLabel, cancelLabel, toast } = removeCopy(entry, today);
    if (await confirm({ title, description, confirmLabel, cancelLabel, variant: 'danger' })) removeLeave({ id: entry.id, message: toast }, { onSuccess: close });
  };

  const mayDecide = (entry: LeaveEntry) => entry.canDecide && !readOnly && isAwaitingDecision(entry);
  const actionsFor = (entry: LeaveEntry): LeaveActions => ({
    ...(mayDecide(entry) && { onApprove: () => approve(entry), onReject: () => setRejecting(entry) }),
    ...(entry.canTakeBack && !readOnly && { onReject: () => setRejecting(entry) }),
    ...(entry.canRemove && !readOnly && { onRemove: () => void remove(entry) }),
    ...(entry.mine && entry.status === 'DECLINED' && !readOnly && { onAskAgain: () => { close(); setShowForm(true); } }),
  });

  const isReady = !isPending && !isError;
  const week = isReady && all.length > 0 && <AwayWeek entries={all} today={today} />;
  const openForm = () => setShowForm(true);

  return (
    <WorkPage title="Leave">
      <WorkToolbar
        scope={scope}
        search={{ value: list.search, onChange: list.setSearch, label: 'Search leave by name, team or reason', placeholder: seesTeam ? 'Search people' : 'Search' }}
        actions={(
          <FilterButton count={list.sheetCount} doneLabel={`Show ${list.shown}`} onReset={() => { list.clearFilters(); }}>
            <FormRows>
              {list.teams.length > 1 && <FormPick label="Team" title="Which team?" anyLabel="All teams" options={list.teams} value={list.team} onChange={list.setTeam} searchPlaceholder="Search teams" />}
              <FormPick label="When" title="When?" anyLabel="Any time" options={PHASE_OPTIONS} value={list.phase ?? ''} onChange={list.setPhase} />
            </FormRows>
          </FilterButton>
        )}
        primary={readOnly ? undefined : { label: createLabel, onClick: openForm }}
      />

      <SplitView
        side={(
          <>
            {record && <LeaveDetail key={record.id} entry={record} all={all} today={today} now={now} actions={actionsFor(record)} onLeave={close} />}
            {beside && week}
          </>
        )}
      >
        {isReady && all.length > 0 && <PhoneCountPills fit label="Show leave" items={STATUS_FILTERS} counts={list.counts} countsReady active={list.status} onPick={list.setStatus} />}
        <HodLateBanner counts={hodLate} one="leave request" many="leave requests" ask="please approve or reject" />

        {isPending && <PhoneListSkeleton label="Loading leave" />}
        {isError && <InlineError message="We couldn't load the leave list. Check your connection and try again." onRetry={() => void refetch()} />}
        {isReady && all.length === 0 && (
          <PhoneEmpty icon={CalendarOff} title="Nobody is away" text={seesTeam ? 'Leave and requests from the team will show here.' : 'Need a day off? Ask here and you will hear back within a day.'}>
            {!readOnly && <Button onClick={openForm} className="mt-3 font-display max-sm:hidden">{createLabel}</Button>}
          </PhoneEmpty>
        )}
        {isReady && all.length > 0 && groups.length === 0 && (
          <PhoneEmpty icon={Search} title="No leave matches" text="Try another name, team or status.">
            <Button variant="outline" onClick={list.clearFilters} className="mt-3 font-display">Clear search and filters</Button>
          </PhoneEmpty>
        )}

        <TabSlide at={STATUS_FILTERS.findIndex((s) => s.key === list.status)} className="flex flex-col gap-4">
          {groups.map(({ key, title, total, entries }, i) => (
            <Fragment key={key}>
              {!beside && i === afterWeek && week}
              <PhoneListSection
                title={title}
                count={total}
                aside={total > entries.length && (
                  <button type="button" onClick={() => setAllPast(true)} className="-my-3 flex min-h-11 cursor-pointer items-center rounded-lg px-1 font-semibold text-primary-600 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300">
                    See all {total}
                  </button>
                )}
              >
                {entries.map((entry) => {
                  const buttons = mayDecide(entry) && entry.id !== selectedId;
                  return (
                    <LeaveRow
                      key={entry.id}
                      entry={entry}
                      today={today}
                      now={now}
                      own={!seesTeam && entry.mine}
                      selected={entry.id === selectedId}
                      onOpen={open}
                      onApprove={buttons ? approve : undefined}
                      onReject={buttons ? setRejecting : undefined}
                    />
                  );
                })}
              </PhoneListSection>
            </Fragment>
          ))}
          {!beside && afterWeek < 0 && week}
        </TabSlide>
      </SplitView>

      {!readOnly && <Fab actions={[{ key: 'leave', label: createLabel, icon: Plus, onClick: openForm }]} />}
      {showForm && <LeaveForm today={today} onClose={() => setShowForm(false)} />}
      {rejecting && (
        <RejectLeave
          entry={rejecting}
          today={today}
          busy={rejectPending}
          onClose={() => setRejecting(null)}
          onConfirm={(note) => reject({ entry: rejecting, note }, { onSuccess: () => { setRejecting(null); close(); } })}
        />
      )}
    </WorkPage>
  );
};
