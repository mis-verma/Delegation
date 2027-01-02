import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useDoneLast } from '../../../lib/useDoneLast';
import { useRefreshOnNewDay } from '../useRefreshOnNewDay';
import { useRefreshOnClosing } from '../useRefreshOnClosing';
import { Undo2, ClipboardCheck, History, Store, ChevronRight, AlarmClock, Repeat, User, LayoutList, Table2, Kanban, Building2, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { IconChip, Skeleton, SmoothShow, PageNav, ViewToggle, EmptyState, InlineError, PANEL_CLASS, type ViewTab, PageBackButton } from '../../../components';
import { CreatedRangeBanner, CreatedRangePicker } from '../../../components/createdRangeBanner';
import { useCreatedRange } from '../../../lib/createdRange';
import {
OptionsSheet,OptionSection,OptionSegmented,OptionSelect,ChoiceChip,ChoiceIcon,ChoiceWrap,ChoiceClear,
} from '../../../components/optionsSheet';
import { useIsMobile, useMediaQuery } from '../../../lib/useMediaQuery';
import { cn } from '@/lib/utils';
import { useAuth } from '../../../context/AuthContext';
import { ADMIN_AREA_ROLES, AUDIT_TEAM_ROLES, OWN_SCOPE_ROLES } from '../../../api/auth';
import { useMyChecklistInstancesPageQuery, useMyFocusChecklistsQuery, useChecklistInstanceSummaryQuery, useAssignableUsersQuery, useDepartmentsQuery } from '../hook';
import { useStoresQuery } from '../../tickets/hook';
import { toFilterPeople } from '../../../lib/filterPeople';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { ChecklistCadenceTabs, ChecklistScopeTabs } from './ChecklistListTabs';
import { ChecklistQuestionList } from './ChecklistQuestionList';
import { ChecklistQuestionFeed, FeedSkeleton } from './ChecklistQuestionFeed';
import { useMyProfileQuery } from '../../settings/hook';
import { CADENCE_TABS, cadenceNoun, countRuns, useCadenceTab } from './useCadenceTab';
import { cadenceRange, isDatedCadence, OWN_WINDOW, withYesterday, type DayRange } from './cadenceWindow';
import { UpcomingChecklists } from './UpcomingChecklists';
import { CompletedGroup } from './CompletedGroup';
import { ChecklistInstanceTable } from './ChecklistInstanceTable';
import { ChecklistInstanceBoard } from './ChecklistInstanceBoard';
import { isSendBackLocking } from './sendBackLock';
import { DangerStrip, MissedStrip } from './DangerStrip';
import { isSubmittedStatus } from './PhotoRemovalContext';
import { MyChecklistsQuickStats, type MyChecklistsQuickFilterKey, type MyChecklistsQuickFilterCounts } from './MyChecklistsQuickStats';
import { RECURRENCE_LABEL, VERIFICATION_STATUS_LABEL, VERIFICATION_CHIP, todayPeriodBoundIso, instanceDeadline, isChecklistVisibleInWindow, isInstanceEnded, isInstanceInLateWindow, isPastAudit, getInstanceView } from '../checklistDisplay';
import { isPointsScored } from '../pointsScore';
import { useHeldWhile } from '../../../lib/useHeldWhile';
import { useNow } from '../../../lib/useNow';
import { windowLabel } from '../../scores/useScoreWindow';
import { PeoplePicker } from '../../../components/userMultiSelect';
import { readCsv, readOneOf, useUrlSync } from '../../../lib/useUrlSync';
import type { ChecklistInstance, ChecklistInstanceStatus, ChecklistVerificationStatus } from '../../../api/checklistInstances';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { useViewSwap } from '@/lib/useViewSwap';
import { useTabSlide } from '@/lib/useTabSlide';
import { CARD_CLASS } from '@/components/card';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

type View = 'list' | 'board' | 'table';
/** What the list area shows: a picked view, the questions-only links, or (phones, one cadence) every question to answer in place. */
type ListMode = View | 'questions' | 'feed';
const VIEW_TABS: ViewTab<View>[] = [
  { key: 'list', label: 'List', icon: LayoutList },
  { key: 'board', label: 'Board', icon: Kanban, mobileHidden: true },
  { key: 'table', label: 'Table', icon: Table2, mobileHidden: true },
];

type SortKey = 'recent' | 'dueSoonest' | 'titleAsc';
const SORT_LABEL: Record<SortKey, string> = { recent: 'Today first', dueSoonest: 'Due soonest', titleAsc: 'Title A-Z' };
const SORT_COMPARATORS: Record<SortKey, (a: ChecklistInstance, b: ChecklistInstance) => number> = {
  recent: () => 0,
  dueSoonest: (a, b) => instanceDeadline(a) - instanceDeadline(b),
  titleAsc: (a, b) => a.title.localeCompare(b.title),
};

const isRunAnswered = (i: ChecklistInstance) => i.items.length > 0 && i.items.every((it) => it.isDone);
const isRunDone = (i: ChecklistInstance) => isRunAnswered(i) && isSubmittedStatus(i.verificationStatus);

const needsAction = (i: ChecklistInstance) =>
  i.verificationStatus === 'REJECTED' ||
  (i.verificationStatus === 'NOT_SUBMITTED' && isRunAnswered(i)) ||
  (i.recurrence === 'ONE_TIME' && !isRunAnswered(i));

type GroupByKey = 'recurrence' | 'store' | 'person';
const GROUP_BY_LABEL: Record<GroupByKey, string> = { recurrence: 'Recurrence', store: 'Store', person: 'Person' };
/** Audits stand on their own, after the checklists, however often they repeat. */
const AUDITS_GROUP = 'Audits';
const GROUP_BY_ICON: Record<GroupByKey, typeof Repeat> = { recurrence: Repeat, store: Store, person: User };
const SORT_KEYS = Object.keys(SORT_LABEL) as SortKey[];
const GROUP_KEYS = Object.keys(GROUP_BY_LABEL) as GroupByKey[];

const RECURRENCES = Object.keys(RECURRENCE_LABEL) as ChecklistRecurrence[];
const VERIFICATIONS = Object.keys(VERIFICATION_STATUS_LABEL) as ChecklistVerificationStatus[];

const QUICK_FILTER_LABEL: Record<MyChecklistsQuickFilterKey, string> = {
  pending: 'Not done', completed: 'Done today', due: 'In time', overdue: 'Missed',
};
const QUICK_FILTER_KEYS = Object.keys(QUICK_FILTER_LABEL) as MyChecklistsQuickFilterKey[];

const CARD_GRID = 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3';

const PAGE_SIZE = 50;
const NO_INSTANCES: ChecklistInstance[] = [];

const NARROW_QUERY = '(max-width: 639px)';

const CardSkeleton = () => (
  <div className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-4')} aria-hidden>
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
    <div className="flex items-center gap-1.5">
      <Skeleton className="h-7 w-20 rounded-full" />
      <Skeleton className="h-7 w-28 rounded-full" />
    </div>
    <div className="flex items-center gap-3">
      <Skeleton className="h-1.5 flex-1 rounded-full" />
      <Skeleton className="h-4 w-14" />
    </div>
  </div>
);

const InstancesSkeleton = ({ view }: { view: ListMode }) => {
  if (view === 'feed') return <FeedSkeleton />;
  if (view === 'board') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {[2, 1, 1].map((cards, col) => (
          <div key={col} className="flex flex-col gap-3 lg:rounded-2xl lg:border lg:border-border/60 lg:p-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5 lg:px-2 lg:py-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-8 rounded-full" />
            </div>
            {Array.from({ length: cards }).map((_, i) => <CardSkeleton key={i} />)}
          </div>
        ))}
      </div>
    );
  }
  if (view === 'table') {
    return (
      <div className={cn(PANEL_CLASS, 'w-full overflow-hidden')} aria-hidden>
        <div className="bg-primary-800 px-3 py-3"><Skeleton className="h-4 w-24 bg-white/20" /></div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-3 py-2.5 border-b border-border/40 last:border-b-0">
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full hidden md:block" />
            <Skeleton className="h-4 w-24 hidden lg:block" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={CARD_GRID}>
      {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
    </div>
  );
};

export const MyChecklists = () => {
  const [page, setPage] = useKeptOnBack('page', 1);
  const toFirstPage = useCallback(() => setPage(1), [setPage]);
  const [cadenceTab, cadence, setCadenceTab] = useCadenceTab(toFirstPage);
  const [searchParams] = useSearchParams();
  const [quickFilter, setQuickFilter] = useState<MyChecklistsQuickFilterKey | null>(() => readOneOf(searchParams, 'status', QUICK_FILTER_KEYS));

  const [storeId, setStoreId] = useState<string>(() => searchParams.get('store') ?? '');
  const { data: stores, isLoading: storesLoading } = useStoresQuery();
  const storeOptions = useMemo(() => (stores ?? []).filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name })), [stores]);
  const storeNameById = useMemo(() => new Map(storeOptions.map((s) => [s.id, s.name])), [storeOptions]);

  const [pickedView, setView] = useKeptOnBack<View>('view', 'board');
  const isNarrow = useMediaQuery(NARROW_QUERY);
  const view: View = isNarrow ? 'board' : pickedView;
  const { stageRef, swapView } = useViewSwap(view, setView);
  useTabSlide(stageRef, CADENCE_TABS.findIndex((t) => t.value === cadenceTab));
  // A JS check, not a CSS toggle: the feed mounts live answer cards, so it must not also render hidden beside the cards.
  const isPhone = useIsMobile();
  const [sort, setSort] = useState<SortKey>(() => readOneOf(searchParams, 'sort', SORT_KEYS) ?? 'recent');
  const [groupBy, setGroupBy] = useState<GroupByKey>(() => readOneOf(searchParams, 'group', GROUP_KEYS) ?? 'recurrence');
  const [recurrence, setRecurrence] = useState<ChecklistRecurrence | ''>(() => readOneOf(searchParams, 'repeat', RECURRENCES) ?? '');
  const [verificationStatus, setVerificationStatus] = useState<ChecklistVerificationStatus | ''>(() => readOneOf(searchParams, 'review', VERIFICATIONS) ?? '');
  const [departmentId, setDepartmentId] = useState(() => searchParams.get('dept') ?? '');
  const { data: allDepartments } = useDepartmentsQuery();
  const departmentOptions = useMemo(() => (allDepartments ?? []).filter((d) => d.isActive), [allDepartments]);
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() => readCsv(searchParams, 'people'));
  useUrlSync({
    status: quickFilter,
    store: storeId || null,
    sort: sort === 'recent' ? null : sort,
    group: groupBy === 'recurrence' ? null : groupBy,
    repeat: recurrence || null,
    review: verificationStatus || null,
    dept: departmentId || null,
    people: assigneeIds,
  });
  const [showOptions, setShowOptions] = useState(false);

  const { user } = useAuth();
  // Admin/PC can switch a person (e.g. an accounts head) to questions by cadence, with no checklist names.
  const questionView = useMyProfileQuery().data?.checklistQuestionView === true;
  const listMode: ListMode = (isPhone && cadence && cadence !== 'AUDIT' && 'feed') || (questionView && 'questions') || view;
  const ownScopeOnly = !!user && OWN_SCOPE_ROLES.includes(user.role);
  const { data: assignableUsers, isLoading: peopleLoading } = useAssignableUsersQuery(undefined, undefined, undefined, !ownScopeOnly);
  const people = useMemo(() => toFilterPeople(assignableUsers), [assignableUsers]);
  const peopleNameById = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people]);

  const todayBound = todayPeriodBoundIso();
  const windowTo = todayBound.slice(0, 10);
  // Weekly and longer tabs count their own period, with what is already open ahead of its due day.
  const dated = isDatedCadence(cadence);
  const ownWindow = OWN_WINDOW[cadenceTab];
  const figures = cadenceRange(cadence, ownWindow, windowTo);
  const doneWindow = dated ? figures : { from: windowTo, to: windowTo };
  // Only Admin and PC look back at what was missed. Everyone else sees a missed one for a day.
  const seesOldMissed = !!user && ADMIN_AREA_ROLES.includes(user.role);
  const missed = seesOldMissed ? { status: 'MISSED', ...withYesterday(figures, windowTo) } as const : { status: 'JUST_MISSED' } as const;
  const lists: Record<MyChecklistsQuickFilterKey, Partial<DayRange> & { status: ChecklistInstanceStatus }> = {
    pending: { status: 'FILLABLE', ...figures },
    completed: { status: 'COMPLETED', ...doneWindow },
    due: { status: 'DUE', ...figures },
    overdue: missed,
  };
  const listed = quickFilter ? lists[quickFilter] : undefined;
  const createdRange = useCreatedRange();
  const rangeFrom = createdRange.range ? new Date(createdRange.range.from).toISOString() : undefined;
  const rangeTo = createdRange.range ? new Date(createdRange.range.to - 1).toISOString() : undefined;
  const scope = {
    storeId: storeId || undefined,
    recurrence: recurrence || undefined,
    cadence,
    verificationStatus: verificationStatus || undefined,
    departmentId: departmentId || undefined,
    assigneeIds: assigneeIds.length ? assigneeIds : undefined,
  };
  const instanceFilter = {
    ...scope,
    status: listed?.status,
    from: rangeFrom ?? listed?.from,
    to: rangeTo ?? listed?.to,
    // Without a figure picked the list is what there is to do now, so older pages have nothing to show.
    current: !quickFilter || undefined,
  };
  const { data: instancePage, isPending, isPlaceholderData, isError, refetch, dataUpdatedAt } = useMyChecklistInstancesPageQuery(instanceFilter, { page, limit: PAGE_SIZE });
  const allInstances = instancePage?.data ?? NO_INSTANCES;
  const { data: focusRuns } = useMyFocusChecklistsQuery();
  const serverPages = instancePage?.meta.totalPages;
  if (serverPages !== undefined && page > Math.max(1, serverPages)) setPage(Math.max(1, serverPages));

  const activeOptionsCount = [storeId, recurrence, verificationStatus, departmentId, assigneeIds.length].filter(Boolean).length;

  const paged = <V,>(set: (value: V) => void) => (value: V) => {
    set(value);
    setPage(1);
  };
  const changeStore = paged(setStoreId);
  const changeRecurrence = paged(setRecurrence);
  const changeVerification = paged(setVerificationStatus);
  const changeDepartment = paged(setDepartmentId);
  const changeAssignees = paged(setAssigneeIds);
  const clearOptions = () => { setSort('recent'); setRecurrence(''); setVerificationStatus(''); setDepartmentId(''); setAssigneeIds([]); changeStore(''); };

  const toggleQuickFilter = useCallback((key: MyChecklistsQuickFilterKey) => {
    setQuickFilter((prev) => (prev === key ? null : key));
    setPage(1);
  }, [setPage]);

  const clearAllFilters = () => { clearOptions(); setQuickFilter(null); setCadenceTab('ALL'); };

  const { data: summary, isPending: summaryIsPending, isError: summaryIsError, refetch: refetchSummary } = useChecklistInstanceSummaryQuery({ mine: true, ...scope, ...figures });
  const { data: todaySummary, isPending: todaySummaryIsPending, isError: todaySummaryIsError, refetch: refetchTodaySummary } = useChecklistInstanceSummaryQuery({ mine: true, ...scope, ...doneWindow });
  const missedRuns = useMyChecklistInstancesPageQuery({ ...scope, ...missed }, { page: 1, limit: 2 });
  // The banner is only for the last day.
  const justMissed = useMyChecklistInstancesPageQuery({ ...scope, status: 'JUST_MISSED' }, { page: 1, limit: 2 }).data;
  const justMissedCount = justMissed?.meta.total ?? 0;
  const missedCount = missedRuns.data?.meta.total ?? 0;
  const summaryPending = summaryIsPending || todaySummaryIsPending || missedRuns.isPending;
  const summaryFailed = (summaryIsError && !summary) || (todaySummaryIsError && !todaySummary) || (missedRuns.isError && !missedRuns.data);
  const retrySummaries = () => { void refetchSummary(); void refetchTodaySummary(); void missedRuns.refetch(); };
  const counts = useMemo<MyChecklistsQuickFilterCounts>(() => ({
    pending: summary?.fillable ?? 0,
    completed: todaySummary?.completed ?? 0,
    due: summary?.due ?? 0,
    overdue: missedCount,
  }), [summary, todaySummary, missedCount]);

  const sortedInstances = useMemo(() => [...allInstances].sort(SORT_COMPARATORS[sort]), [allInstances, sort]);

  const now = useNow();
  useRefreshOnNewDay();
  useRefreshOnClosing(isPlaceholderData || quickFilter === 'overdue' ? 0 : sortedInstances.filter((i) => isInstanceEnded(i, now)).length);
  const instances = useMemo(() => {
    if (quickFilter === 'overdue') return sortedInstances;
    // A missed one leaves the list as soon as it closes. It counts under Missed, and the banner names it for a day.
    const open = sortedInstances.filter((i) => !isInstanceEnded(i, now));
    if (quickFilter) return open;
    return open.filter((i) => !isPastAudit(i, now) && (isChecklistVisibleInWindow(i, now) || needsAction(i)));
  }, [sortedInstances, now, quickFilter]);

  const { pending: pendingRuns, done: doneRuns } = useDoneLast(instances, isRunDone);
  const [doneOpen, setDoneOpen] = useKeptOnBack('done-open', true);
  // A finished run folds away and opens under Completed; a new filter or page starts the feed again, once its runs are here.
  const feedKey = useHeldWhile(JSON.stringify([instanceFilter, page]), isPlaceholderData);

  const lateNowCount = useMemo(
    () => instances.filter((i) => isInstanceInLateWindow(i, isRunAnswered(i), now)).length,
    [instances, now],
  );
  const draftCount = useMemo(() => instances.filter((i) => getInstanceView(i, now).draft).length, [instances, now]);

  const totalPages = Math.max(1, serverPages ?? 1);

  const grouped = useMemo(() => {
    if (listMode !== 'list') return [];
    const groups = new Map<string, ChecklistInstance[]>();
    const addTo = (key: string, instance: ChecklistInstance) => {
      const group = groups.get(key);
      if (group) group.push(instance); else groups.set(key, [instance]);
    };
    const groupsOf: Record<GroupByKey, (i: ChecklistInstance) => string[]> = {
      person: (i) => (i.assigneeIds.length ? i.assigneeIds.map((id) => peopleNameById.get(id) ?? (peopleLoading ? 'Loading people' : 'Unknown')) : ['Unassigned']),
      store: (i) => [i.storeId ? (storeNameById.get(i.storeId) ?? (storesLoading ? 'Loading stores' : 'Unknown store')) : 'No store'],
      recurrence: (i) => [isPointsScored(i) ? AUDITS_GROUP : RECURRENCE_LABEL[i.recurrence]],
    };
    for (const instance of pendingRuns) for (const key of groupsOf[groupBy](instance)) addTo(key, instance);
    return [...groups.entries()].sort(([a], [b]) => Number(a === AUDITS_GROUP) - Number(b === AUDITS_GROUP));
  }, [listMode, pendingRuns, groupBy, peopleNameById, storeNameById, peopleLoading, storesLoading]);

  const sendBack = useMemo(() => {
    const rejectedById = new Map<string, ChecklistInstance>();
    for (const i of [...(focusRuns ?? []), ...allInstances]) if (i.verificationStatus === 'REJECTED') rejectedById.set(i.id, i);
    const rejected = [...rejectedById.values()];
    const locked = rejected.some((i) => isSendBackLocking(i.sentBackAt, now));
    const fixTimes = rejected.map((i) => (i.sentBackFixBy ? new Date(i.sentBackFixBy).getTime() : null)).filter((t): t is number => t !== null && Number.isFinite(t));
    const fixBy = fixTimes.length ? Math.min(...fixTimes) : null;
    return { count: rejected.length, firstId: rejected[0]?.id ?? '', locked, fixBy };
  }, [allInstances, focusRuns, now]);

  const auditTotal = instances.filter(isPointsScored).length;
  const questionTotal = instances.reduce((sum, run) => sum + (isPointsScored(run) ? 0 : run.items.length), 0);
  const feedLabel = [
    auditTotal > 0 && countRuns('AUDIT', auditTotal),
    questionTotal > 0 && `${questionTotal} ${questionTotal === 1 ? 'question' : 'questions'}`,
  ].filter(Boolean).join(', ') || countRuns(cadenceTab, 0);
  const toggleDone = () => setDoneOpen((v) => !v);
  const listBody: Record<ListMode, () => ReactNode> = {
    feed: () => <ChecklistQuestionFeed key={feedKey} pending={pendingRuns} done={doneRuns} updatedAt={dataUpdatedAt} doneOpen={doneOpen} onToggleDone={toggleDone} hideTitles={questionView} />,
    questions: () => <ChecklistQuestionList instances={instances} />,
    list: () => (
      <div className="flex flex-col gap-6">
        {grouped.map(([groupLabel, group]) => (
          <section key={groupLabel} aria-label={groupLabel} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 className="t-card font-display font-bold text-text">{groupLabel}</h2>
              <IconChip label={group.length} />
              <span className="h-px flex-1 bg-border/60" aria-hidden="true" />
            </div>
            <div className={CARD_GRID}>
              {group.map(instance => <ChecklistInstanceCard key={instance.id} instance={instance} />)}
            </div>
          </section>
        ))}
        {doneRuns.length > 0 && (
          <CompletedGroup
            id="my-checklists-completed"
            count={doneRuns.length}
            total={instances.length}
            hint="What you finished moves here"
            open={doneOpen}
            onToggle={toggleDone}
            bodyClassName={CARD_GRID}
          >
            {doneRuns.map((instance) => <ChecklistInstanceCard key={instance.id} instance={instance} />)}
          </CompletedGroup>
        )}
      </div>
    ),
    board: () => <ChecklistInstanceBoard instances={instances} missedOnly={quickFilter === 'overdue'} />,
    table: () => (
      <ChecklistInstanceTable
        instances={instances}
        storeNameById={storeNameById}
        peopleNameById={peopleNameById}
        lookupsPending={storesLoading || peopleLoading}
      />
    ),
  };

  const hasActiveFilters = !!quickFilter || activeOptionsCount > 0 || !!cadence;
  const onlyDatedTab = dated && !quickFilter && activeOptionsCount === 0;

  return (
    <div className="flex flex-col gap-3 pt-2.5 mx-auto w-full max-w-(--container-width)">
      <PageBackButton />
      <CreatedRangeBanner range={createdRange.range} onClear={createdRange.clear} noun="checklists" />
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <ChecklistScopeTabs current="mine" />
        <ChecklistCadenceTabs value={cadenceTab} onChange={setCadenceTab} />
      </div>
      <div className="flex flex-col gap-3">
        <h1 className="sr-only">My Checklists</h1>
        {sendBack.count > 0 && (
          <DangerStrip icon={Undo2}>
            <span className="min-w-0 flex-1 t-card font-display font-semibold sm:hidden">
              {sendBack.count} sent back{sendBack.locked ? ', others are locked' : ''}
            </span>
            <span className="min-w-0 flex-1 t-card font-display font-semibold max-sm:hidden">
              {sendBack.count === 1 ? '1 checklist was sent back to you.' : `${sendBack.count} checklists were sent back to you.`}{' '}
              {sendBack.locked ? `Fix ${sendBack.count === 1 ? 'it' : 'them'} to unlock your other checklists.` : `Fix ${sendBack.count === 1 ? 'it' : 'them'} soon, or your other checklists will lock.`}
              {sendBack.fixBy !== null && (now >= sendBack.fixBy ? ' The fix time has passed.' : ` Fix by ${new Date(sendBack.fixBy).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}.`)}
            </span>
            <Link
              to={`/checklists/${sendBack.firstId}`}
              viewTransition
              className="inline-flex h-11 shrink-0 items-center rounded-full bg-white px-3.5 t-meta font-display font-bold text-alert outline-none transition-colors duration-150 hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white/70 sm:h-9"
            >
              Fix now
            </Link>
          </DangerStrip>
        )}

        <SmoothShow show={lateNowCount + draftCount > 0} className="-mt-3 pt-3">
          <DangerStrip icon={AlarmClock}>
            <span className="min-w-0 flex-1 t-card font-display font-semibold sm:hidden">
              {[lateNowCount > 0 && `${lateNowCount} overdue`, draftCount > 0 && `${draftCount} not submitted`].filter(Boolean).join(' · ')}
            </span>
            <span className="min-w-0 flex-1 t-card font-display font-semibold max-sm:hidden">
              {[
                lateNowCount > 0 && `${countRuns(cadenceTab, lateNowCount)} ${lateNowCount === 1 ? 'is' : 'are'} overdue. Please fill ${lateNowCount === 1 ? 'it' : 'them'} in now.`,
                draftCount > 0 && `${countRuns(cadenceTab, draftCount)} ${draftCount === 1 ? 'is' : 'are'} filled but not submitted. Please submit ${draftCount === 1 ? 'it' : 'them'}.`,
              ].filter(Boolean).join(' ')}
            </span>
          </DangerStrip>
        </SmoothShow>

        <SmoothShow show={justMissedCount > 0 && quickFilter !== 'overdue'} className="-mt-3 pt-3">
          <MissedStrip count={justMissedCount} latest={justMissed?.data ?? NO_INSTANCES} missed={countRuns(cadenceTab, justMissedCount)} onView={() => toggleQuickFilter('overdue')} />
        </SmoothShow>

        <MyChecklistsQuickStats
          counts={counts}
          unit={ownWindow}
          doneToday={!dated}
          missedForADay={!seesOldMissed}
          active={quickFilter}
          onToggle={toggleQuickFilter}
          isLoading={summaryPending}
          error={summaryFailed}
          onRetry={retrySummaries}
        />
        {summary && !dated && (
          <p className="hidden t-meta font-display text-text-muted sm:block">
            {windowLabel(summary.window.from, summary.window.to)}
            {summary.notCounted > 0 && ` (${summary.notCounted} not counted: no questions, not opened yet, or a holiday)`}
          </p>
        )}
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        {/* Phones have no view toggle here, so the row says how many are listed instead of leaving the filter alone. */}
        {!isPending && (
          <p className="t-card font-display font-semibold text-text-secondary sm:hidden">
            {listMode === 'feed' ? feedLabel : countRuns(cadenceTab, instances.length)}
          </p>
        )}
        {listMode === view && (
          <div className="shrink-0">
            <ViewToggle tabs={VIEW_TABS} value={view} onChange={swapView} storageKey={`view:checklists:${user?.id ?? "anon"}`} />
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-3">
          <CreatedRangePicker createdRange={createdRange} className="hidden sm:inline-flex shrink-0" />
          <OptionsSheet
            isOpen={showOptions}
            setIsOpen={setShowOptions}
            activeCount={activeOptionsCount}
            subtitle={summary ? `${instances.length} of ${summary.total} checklists` : `${instances.length} checklists`}
            onReset={clearOptions}
            canReset={activeOptionsCount > 0 || sort !== 'recent'}
            showLabel={`Show ${countRuns(cadenceTab, instances.length)}`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {listMode === 'list' && (
                <OptionSection label="Group by">
                  <OptionSegmented
                    options={GROUP_KEYS.map((k) => ({ value: k, label: GROUP_BY_LABEL[k], icon: GROUP_BY_ICON[k] }))}
                    value={groupBy}
                    onChange={setGroupBy}
                  />
                </OptionSection>
              )}
              <OptionSection label="Sort by">
                <OptionSelect labels={SORT_LABEL} value={sort} onChange={setSort} />
              </OptionSection>
            </div>

            {storeOptions.length > 1 && (
              <OptionSection label="Store" aside={!!storeId && <ChoiceClear onClick={() => changeStore('')} />}>
                <ChoiceWrap>
                  {storeOptions.map((o) => (
                    <ChoiceChip
                      key={o.id}
                      active={storeId === o.id}
                      onClick={() => changeStore(storeId === o.id ? '' : o.id)}
                      lead={<ChoiceIcon icon={Store} tone="bg-primary-600" />}
                    >
                      {o.name}
                    </ChoiceChip>
                  ))}
                </ChoiceWrap>
              </OptionSection>
            )}

            <OptionSection label="How often" aside={!!recurrence && <ChoiceClear onClick={() => changeRecurrence('')} />}>
              <ChoiceWrap>
                {RECURRENCES.map((r) => (
                  <ChoiceChip
                    key={r}
                    active={recurrence === r}
                    onClick={() => changeRecurrence(recurrence === r ? '' : r)}
                    lead={<ChoiceIcon icon={Repeat} tone="bg-primary-700" />}
                  >
                    {RECURRENCE_LABEL[r]}
                  </ChoiceChip>
                ))}
              </ChoiceWrap>
            </OptionSection>

            <OptionSection label="Approval" aside={!!verificationStatus && <ChoiceClear onClick={() => changeVerification('')} />}>
              <ChoiceWrap>
                {VERIFICATIONS.map((v) => (
                  <ChoiceChip
                    key={v}
                    active={verificationStatus === v}
                    onClick={() => changeVerification(verificationStatus === v ? '' : v)}
                    lead={<ChoiceIcon icon={VERIFICATION_CHIP[v].icon} tone={VERIFICATION_CHIP[v].tone} />}
                  >
                    {VERIFICATION_STATUS_LABEL[v]}
                  </ChoiceChip>
                ))}
              </ChoiceWrap>
            </OptionSection>

            {!ownScopeOnly && departmentOptions.length > 0 && (
              <OptionSection label="Department" aside={!!departmentId && <ChoiceClear onClick={() => changeDepartment('')} />}>
                <ChoiceWrap>
                  {departmentOptions.map((d) => (
                    <ChoiceChip
                      key={d.id}
                      active={departmentId === d.id}
                      onClick={() => changeDepartment(departmentId === d.id ? '' : d.id)}
                      lead={<ChoiceIcon icon={Building2} tone="bg-primary-600" />}
                    >
                      {d.name}
                    </ChoiceChip>
                  ))}
                </ChoiceWrap>
              </OptionSection>
            )}

            {!!people.length && (
              <OptionSection label="Shared with" aside={assigneeIds.length > 0 && <ChoiceClear onClick={() => changeAssignees([])} />}>
                <PeoplePicker title="Shared with" placeholder="Anyone" departments={departmentOptions} selected={assigneeIds} onChange={changeAssignees} />
              </OptionSection>
            )}
          </OptionsSheet>
        </div>
      </div>

      {storeId && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => changeStore('')}
            aria-label={`Remove the ${storeNameById.get(storeId) ?? 'store'} filter`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border bg-surface px-3 t-meta font-display font-semibold text-text-secondary outline-none transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-9"
          >
            <Store size={14} aria-hidden />
            {storeNameById.get(storeId) ?? 'One store'}
            <X size={14} aria-hidden />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-6">
        {isError && (
          <InlineError message="We couldn't load your checklists. Check your connection and try again." onRetry={() => refetch()} />
        )}

        {!isPending && !isError && instances.length === 0 && (
          <EmptyState
            icon={ClipboardCheck}
            title={(quickFilter && `No checklists match "${QUICK_FILTER_LABEL[quickFilter]}"`)
              || (storeId && 'No checklists for this store')
              || (departmentId && 'No checklists shared with this department')
              || (assigneeIds.length > 0 && 'No checklists shared with this person')
              || (dated && `No ${cadenceNoun(cadence)} to fill right now`)
              || 'Nothing to fill in right now'}
            description={onlyDatedTab ? 'It shows here from the day it opens.' : hasActiveFilters ? 'Try clearing the filter to see all your checklists.' : "Nothing is due today. It may be a holiday or your day off, or today's checklists have not been created yet. They show up here as soon as they are. If you were never given a checklist, ask an admin to assign one."}
            action={hasActiveFilters && !onlyDatedTab ? { label: 'Clear filters', onClick: clearAllFilters } : undefined}
          />
        )}

        <div ref={stageRef} className="relative empty:hidden">
          {isPending && <InstancesSkeleton view={listMode} />}
          {!isPending && !isError && instances.length > 0 && listBody[listMode]()}
        </div>

        {!isPending && !isError && totalPages > 1 && (
          <div className="hidden sm:block">
            <PageNav page={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        )}

        {cadence === 'AUDIT' && user && (
          <Link
            // A head's history opens on their whole team, so theirs starts on their own name.
            to={`/checklists/audit-history${AUDIT_TEAM_ROLES.includes(user.role) ? `?person=${user.id}` : ''}`}
            viewTransition
            className={cn(CARD_CLASS, 'flex min-h-11 items-center gap-3 border border-transparent px-4 py-2.5 outline-none transition-all duration-150 ease-out hover:border-primary-500/40 focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] motion-reduce:transition-none')}
          >
            <History size={16} className="shrink-0 text-text-muted" aria-hidden />
            <span className="min-w-0 flex-1 t-card font-display font-semibold text-text">See your earlier audits</span>
            <ChevronRight size={16} className="shrink-0 text-text-muted" aria-hidden />
          </Link>
        )}

        {onlyDatedTab && !isPending && <UpcomingChecklists key={cadence} scope="mine" cadence={cadence} />}
      </div>
    </div>
  );
};
