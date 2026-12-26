import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { haptic } from '../../../lib/haptics';
import { useRefreshOnNewDay } from '../useRefreshOnNewDay';
import { useParams, useNavigate, useSearchParams } from 'react-router';
import { useGoBack } from '../../../lib/historyBack';
import { ArrowDown, ArrowLeft, CheckCheck, ClipboardCheck, ShieldQuestion, CornerUpLeft, Pencil, Clock, ClipboardX, ListTodo, RotateCcw, History } from 'lucide-react';
import { RunActivityDialog } from './RunActivityDialog';
import { useMyExtraWorkingDaysQuery } from '../../admin/holidays/hook';
import { cn } from '@/lib/utils';
import {
  Button, CardMenu, EmptyState, IconChip, InlineError, NoticeBanner, PANEL_CLASS, Skeleton, SlidingTabs, StatusChip, VerificationNoteBanner, ApprovalStatusChip, VerifiedByChip, VerifiedAtChip, type DropdownAction, type SlidingTabOption } from '../../../components';
import { useChecklistInstanceQuery, useRevokeChecklistSubmissionMutation } from '../hook';
import { FillerCanChangeContext } from './useCanReopen';
import { takeBackMsLeft } from './revokeWindow';
import { runHasResponses, useResetRun } from './useResetRun';
import { useReviewDraft } from '../../verification/useReviewDraft';
import { canCompleteAllRun, canSelfCompleteAllRun, canWaiveRun } from './canWaive';
import { answerRightsOf } from './answerRights';
import { NO_MARKS_TEXT, marksOptions, type MarksShow } from './marksFilter';
import { AuditScorePanel, AuditSectionHeading } from './AuditScorePanel';
import { isFinishedOnMarks, isPointsScored, markStateOf, sectionPoints, sectionStarting } from '../pointsScore';
import { AuditRunContext } from './itemNumber';
import { STICKY_HEAD, focusRow, rowDomId } from './focusRow';
import { ReviewEditsProvider } from './ReviewEditsProvider';
import { PhotoRemovalProvider, isSubmittedStatus } from './PhotoRemovalContext';
import { DIVIDED, ReviewEditBar } from './ReviewEditBar';
import { CompleteAllAction } from './CompleteAllAction';
import { SelfCompleteAllAction } from './SelfCompleteAllAction';
import { useMyProfileQuery } from '../../settings/hook';
import { ApiError } from '../../../api/http';
import { RunReview } from './RunReview';
import { SendBackSummary } from './SendBackSummary';
import { CorrectionRoundContext, sentBackAtOf } from './correctionRound';
import { DetailItemRow } from './ChecklistDetailItemRow';
import {
  describeInstanceEnd, dueTooltip, formatDateTime, getInstanceView, instanceClosing, isInstanceEnded, instanceOpensOnLaterDay, isInstanceInLateWindow, isInstanceNotYetOpen,
  runCadenceLabel, formatPeriodSpan, displayTitle } from '../checklistDisplay';
import { useNow } from '../../../lib/useNow';
import { useDoneLast } from '../../../lib/useDoneLast';
import { useRowActivity } from '../../../lib/useRowActivity';
import { SmoothItem } from '../../../components/smoothItem';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { HeadCompleteBanner } from './HeadCompleteBanner';
import { filledAsHead, isDepartmentHead } from './headCompletion';
import { LateCountdownChip, LateWindowBanner } from './LateWindowBanner';
import { KeyDates } from './KeyDates';
import { useAuth } from '../../../context/AuthContext';
import { submitSummaryOf, useSubmitRun } from './fill/useSubmitRun';
import { autoSubmitAtOf } from './autoSubmit';
import { FillBottomBar } from './fill/FillBottomBar';
import { ChecklistHeadline } from './ChecklistHeadline';
import { ChecklistScoreBreakdown } from './ChecklistScoreBreakdown';
import { FillAside } from './fill/FillAside';
import { auditPeopleProgress, photosMissingOf, photosOwed, type FillProgress } from './fill/fillProgress';

const NO_ITEMS: ChecklistInstanceItem[] = [];

type ShowMode = 'all' | 'left' | 'one' | MarksShow;
type RunLabels = { storeName?: string | null; assigneeNames?: string[] };

const isAnswered = (i: ChecklistInstanceItem) => i.isDone || i.isNotApplicable;
const SETTLE_AND_MOVE_MS = 900;

const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;

const namesLine = (names: string[] | undefined, firstNameOnly = false) => {
  if (!names?.length) return null;
  const list = firstNameOnly ? names.map(firstNameOf) : names;
  return list.length <= 2 ? list.join(' and ') : `${list[0]}, ${list[1]} and ${list.length - 2} more`;
};

const DetailSkeleton = () => (
  <div className="flex flex-col gap-3 w-full" role="status" aria-label="Loading checklist">
    <Skeleton className="h-8 pointer-coarse:h-11 w-20 rounded-md max-md:hidden" />
    <div className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3.5 sm:p-4')}>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <div className="flex items-center gap-1.5">
        <Skeleton className="h-7 w-20 rounded-full" />
        <Skeleton className="h-7 w-28 rounded-full" />
      </div>
      <div className="flex flex-col gap-2 pt-1">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
    </div>
    <div className="flex flex-col gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-4 min-h-24')}>
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-8 w-full" />
        </div>
      ))}
    </div>
  </div>
);

export const ChecklistInstanceDetail = () => {
  const { instanceId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  useRefreshOnNewDay();
  const now = useNow();
  const { data: instance, isPending, isError, error, refetch } = useChecklistInstanceQuery(instanceId);
  const draft = useReviewDraft(instanceId || null);
  const submitSummary = useCallback(() => submitSummaryOf(instance ?? { title: 'this checklist', items: NO_ITEMS }), [instance]);
  const backToTeam = useCallback(() => navigate('/checklists/team', { viewTransition: true }), [navigate]);
  const submit = useSubmitRun(instanceId, submitSummary, instance?.canCompleteAsHead ? backToTeam : undefined, !!instance && isPointsScored(instance));
  const sentBackId = instance?.verificationStatus === 'REJECTED' && user?.role !== 'ADMIN' && user?.role !== 'PC' ? instance.id : null;
  useEffect(() => { if (sentBackId) haptic('warning'); }, [sentBackId]);
  const status = instance?.verificationStatus;
  const previousStatus = useRef(status);
  useEffect(() => {
    const before = previousStatus.current;
    previousStatus.current = status;
    if (status === 'PENDING_APPROVAL' && (before === 'NOT_SUBMITTED' || before === 'REJECTED') && instance?.submittedBy === user?.id) {
      haptic('success');
      toast.success('Sent for approval. For the next 30 minutes you can still tap Change answers here.');
    }
  }, [status, instance?.submittedBy, user?.id]);
  const { data: myExtraDays } = useMyExtraWorkingDaysQuery();
  const { data: myProfile } = useMyProfileQuery();
  // Admin/PC switch per person: questions by cadence, no checklist names.
  const questionView = myProfile?.checklistQuestionView === true;
  // ?question=<itemId> (from the questions view) opens the run scrolled to that question, once.
  const [searchParams] = useSearchParams();
  const questionId = searchParams.get('question');
  const jumpedTo = useRef<string | null>(null);
  useEffect(() => {
    if (!instance || !questionId || jumpedTo.current === questionId) return;
    if (!instance.items.some((item) => item.id === questionId)) return;
    jumpedTo.current = questionId;
    requestAnimationFrame(() => focusRow(questionId));
  }, [instance, questionId]);
  const [pickedShow, setShow] = useState<ShowMode | null>(null);
  const [oneIndex, setOneIndex] = useState(0);
  const [editAnswers, setEditAnswers] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const goBackAfterDecision = useGoBack(user?.role === 'ADMIN' || user?.role === 'PC' ? '/verify' : '/checklists/approvals', { replace: true });
  const goBackToList = useGoBack('/checklists', { replace: true });
  const resetRun = useResetRun();
  const takeBack = useRevokeChecklistSubmissionMutation();

  const rowIsBusy = useRowActivity(rowDomId);
  const { settling } = useDoneLast(instance?.items ?? NO_ITEMS, isAnswered, rowIsBusy);

  if (isPending) return <DetailSkeleton />;

  const isDeleted = error instanceof ApiError && error.status === 404;
  if (isDeleted) {
    return (
      <div className="w-full py-16 flex flex-col items-center gap-3 text-center">
        <span className="flex items-center justify-center size-12 rounded-lg border border-border/60 bg-muted/60 text-text-muted">
          <ClipboardX className="size-6" strokeWidth={2.25} aria-hidden />
        </span>
        <h1 className="t-section font-display font-bold text-text">This checklist run is no longer available</h1>
        <p className="text-sm font-display text-text-muted max-w-sm">
          It may have been part of a checklist that's since been deleted.
        </p>
        <Button variant="outline" size="sm" onClick={() => navigate('/checklists', { viewTransition: true })}>
          <ArrowLeft size={16} aria-hidden />
          Back to My Checklists
        </Button>
      </div>
    );
  }

  if (isError || !instance) {
    return (
      <div className="w-full">
        <InlineError message="We couldn't load this checklist. Check your connection and try again." onRetry={() => refetch()} />
      </div>
    );
  }

  const { done, total, progress, isComplete, overdue, chipStatus, compliance, verification, doneLate } = getInstanceView(instance, now);
  const labels = instance as typeof instance & RunLabels;
  const isAudit = isPointsScored(instance);
  const sections = isAudit ? sectionPoints(instance.items) : [];
  const isMine = !!user && instance.assigneeIds.includes(user.id);
  const inLateWindow = isInstanceInLateWindow(instance, isComplete, now);
  const isAdmin = user?.role === 'ADMIN';
  const isAdminOrPC = isAdmin || user?.role === 'PC';
  const isMissed = instance.isMissed === true || isInstanceEnded(instance, now);
  const closedWhen = describeInstanceEnd(instance.endedAt ? new Date(instance.endedAt).getTime() : instanceClosing(instance));
  // The department head of a critical run their team missed fills it in like the people on it would have.
  const completesAsHead = instance.canCompleteAsHead === true && !isSubmittedStatus(instance.verificationStatus) && !(isMine && !isMissed);
  const headCanFinishUntil = instance.isCritical && instance.headClosesAt && new Date(instance.headClosesAt).getTime() > now
    ? ` It is critical, so the department head can still complete it until ${describeInstanceEnd(new Date(instance.headClosesAt).getTime())}.`
    : '';
  const canWorkRaw = isAdminOrPC || completesAsHead || (isMine && !isMissed);
  const isLocked = instance.verificationStatus === 'APPROVED';
  const photosRemovable = !isSubmittedStatus(instance.verificationStatus);
  const filledItAsHead = filledAsHead(user, instance);
  const canWaive = canWaiveRun(user, instance) && !filledItAsHead;
  const isHeadViewer = isDepartmentHead(user);
  const reviewsThis = !!user && instance.reviewerIds.includes(user.id);
  const headDone = instance.approvalStage === 'PC' && isHeadViewer && !reviewsThis;
  const canReview =
    instance.verificationStatus === 'PENDING_APPROVAL' &&
    !headDone &&
    !filledItAsHead &&
    !(user?.role === 'PC' && instance.coordinatorRun) &&
    !!user && (user.role === 'ADMIN' || !instance.assigneeIds.includes(user.id)) && (isAdminOrPC || instance.reviewerIds.includes(user.id));
  const rights = answerRightsOf(user?.role);
  const canWork = canWorkRaw;
  const answersLocked = isLocked && !rights.whenApproved;
  const notYetOpen = isInstanceNotYetOpen(instance);
  const photosMissing = photosMissingOf(instance.items);
  const canSubmit =
    (isAdmin || isMine || completesAsHead) && canWork && isComplete && !notYetOpen &&
    (instance.verificationStatus === 'NOT_SUBMITTED' || instance.verificationStatus === 'REJECTED') &&
    photosMissing.count === 0;
  const resubmit = instance.verificationStatus === 'REJECTED';
  const overtime = (myExtraDays ?? []).find((d) => d.date === instance.periodStart.slice(0, 10));
  const answered = (i: (typeof instance.items)[number]) => i.isDone || i.isNotApplicable;
  const left = Math.max(0, total - done);
  const showCompleteAll = left > 0 && photosMissing.count === 0 && !notYetOpen && canCompleteAllRun(user, instance, myProfile?.canCompleteAll === true);
  const showSelfCompleteAll = left > 0 && photosMissing.count === 0 && !notYetOpen && canWork && canSelfCompleteAllRun(user, instance);
  const fillProgress: FillProgress = { done, total, left, overdue, people: auditPeopleProgress(instance.items), photosMissing };
  // A run whose every question is not applicable still has to be handed in, so it counts as fillable too.
  const filling = canWork && !answersLocked && instance.items.length > 0;
  // Once a run is handed in with nothing left to add, the side column has no job and the questions take its room.
  const showAside = filling && (!isSubmittedStatus(instance.verificationStatus) || left > 0 || photosMissing.count > 0);
  const show: ShowMode = pickedShow ?? 'all';
  const lastIndex = Math.max(0, instance.items.length - 1);
  const currentIndex = Math.min(oneIndex, lastIndex);
  const shownItems = show === 'left'
    ? instance.items.filter((i) => !answered(i))
    : show === 'one'
      ? instance.items.slice(currentIndex, currentIndex + 1)
      : show === 'all'
        ? instance.items
        : instance.items.filter((i) => markStateOf(i) === show);
  const goToItem = (target: ChecklistInstanceItem) => {
    const move = () => requestAnimationFrame(() => focusRow(target.id));
    if (show === 'one') {
      setOneIndex(instance.items.indexOf(target));
      requestAnimationFrame(move);
      return;
    }
    const switching = show !== 'all' && !shownItems.includes(target);
    if (switching) setShow('all');
    if (settling.size > 0) window.setTimeout(move, SETTLE_AND_MOVE_MS);
    else if (switching) requestAnimationFrame(move);
    else move();
  };
  const goToNext = () => {
    const next = instance.items.find((i) => !answered(i));
    if (next) goToItem(next);
  };
  const goToPhoto = (id: string) => {
    const target = instance.items.find((i) => i.id === id);
    if (target) goToItem(target);
  };
  const verificationNote = instance.verificationNote;
  const finishedOnMarks = isFinishedOnMarks(instance);
  const showBanners =
    completesAsHead ||
    inLateWindow ||
    isMissed ||
    notYetOpen ||
    instance.verificationStatus === 'PENDING_APPROVAL' ||
    finishedOnMarks ||
    (instance.verificationStatus === 'APPROVED' && !!verificationNote) ||
    (instance.verificationStatus === 'NOT_SUBMITTED' && !!verificationNote) ||
    instance.verificationStatus === 'REJECTED';
  const metaParts = isMine
    ? [isAudit && runCadenceLabel(instance), namesLine(labels.assigneeNames, true)].filter(Boolean)
    : [
        labels.storeName,
        namesLine(labels.assigneeNames),
        `${runCadenceLabel(instance)}, ${formatPeriodSpan(instance)}`,
      ].filter(Boolean);
  const showOptions: SlidingTabOption<ShowMode>[] = [
    { value: 'all', label: 'All' },
    ...(isAudit ? marksOptions(instance.items) : []),
    ...(left > 0 || show === 'left' ? [{ value: 'left' as const, label: `Left ${left}` }] : []),
    ...(filling ? [{ value: 'one' as const, label: 'One by one', wideOnly: true }] : []),
  ];
  const changeShow = (next: ShowMode) => {
    if (next === 'one') setOneIndex(Math.max(0, instance.items.findIndex((i) => !answered(i))));
    setShow(next);
  };
  const lateChip = inLateWindow ? <LateCountdownChip instance={instance} now={now} /> : null;
  // The person filling it may change any answer until they submit; after that, for 30 minutes, they take it back first.
  const fillerCanChange = (isMine || completesAsHead) && instance.verificationStatus === 'NOT_SUBMITTED' && canWork && !answersLocked;
  const changeMsLeft = takeBackMsLeft(instance, user?.id, now);
  const changeMinutesLeft = Math.max(1, Math.ceil(changeMsLeft / 60_000));
  const changeAnswers = changeMsLeft > 0 && (
    <span className="flex flex-wrap items-center justify-between gap-2 pt-2">
      <span className="t-meta text-text-secondary">
        Spotted a mistake? You can change answers for {changeMinutesLeft} more {changeMinutesLeft === 1 ? 'minute' : 'minutes'}. Every answer is kept; submit again when done.
      </span>
      <Button
        variant="outline"
        size="sm"
        className="h-11 shrink-0 sm:h-9"
        disabled={takeBack.isPending}
        isLoading={takeBack.isPending}
        onClick={() => takeBack.mutate(
          { id: instance.id, keepAnswers: true },
          { onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't take it back. Try again.") },
        )}
      >
        {!takeBack.isPending && <Pencil size={14} aria-hidden />}
        Change answers
      </Button>
    </span>
  );
  const hasResponses = runHasResponses(instance);
  const canReset = isAdminOrPC && hasResponses;
  const canStartOver = !isAdminOrPC && isMine && fillerCanChange && hasResponses;
  const autoSubmitAt = autoSubmitAtOf(instance.items);
  const manageActions: DropdownAction[] = [
    { label: 'Edit template', hint: 'Changes apply to future runs, not this one', icon: Pencil, onClick: () => navigate(`/admin/scheduled-checklists/builder/${instance.definitionId}`, { viewTransition: true }) },
    { label: 'Activity', hint: 'Who answered or changed what', icon: History, onClick: () => setActivityOpen(true) },
    ...(canReset ? [{ label: 'Reset answers', hint: 'Clears every answer, remark and photo', icon: RotateCcw, variant: 'destructive' as const, separatorBefore: true, onClick: () => void resetRun.run(instance) }] : []),
  ];

  // A submitted run reads like the approval queue for everyone but the people who filled it.
  const filledItSelf = isMine || instance.submittedBy === user?.id;
  const showsReview = canReview || (!filledItSelf && !editAnswers && isSubmittedStatus(instance.verificationStatus));
  if (showsReview) {
    const mayEdit = isAdminOrPC && !answersLocked;
    return (
      <div className="flex w-full flex-col gap-3">
        <Button variant="ghost" size="sm" className="self-start max-md:hidden" onClick={goBackToList} aria-label="Back">
          <ArrowLeft size={16} aria-hidden />
          Back
        </Button>
        <RunReview
          instance={instance}
          draft={draft}
          canDecide={canReview}
          onDecided={goBackAfterDecision}
          onEditAnswers={mayEdit ? () => setEditAnswers(true) : undefined}
          menu={isAdminOrPC ? (
            <div className="flex items-center gap-1">
              {isAdmin && !isAudit && <div className="max-sm:hidden"><ChecklistScoreBreakdown definitionId={instance.definitionId} title={displayTitle(instance.title)} /></div>}
              <CardMenu name={displayTitle(instance.title)} items={manageActions} busy={resetRun.isPending} />
            </div>
          ) : undefined}
        />
        {isAdminOrPC && <RunActivityDialog open={activityOpen} onClose={() => setActivityOpen(false)} instanceId={instance.id} items={instance.items} />}
      </div>
    );
  }

  return (
    <ReviewEditsProvider
      instanceId={instanceId}
      items={instance.items}
      enabled={false}
      canUnanswer={rights.unanswer || fillerCanChange}
      filling={fillerCanChange}
    >
    <FillerCanChangeContext.Provider value={fillerCanChange}>
    <PhotoRemovalProvider value={photosRemovable}>
    <div className="flex flex-col gap-3 w-full">
      <Button variant="ghost" size="sm" className="self-start max-md:hidden" onClick={editAnswers ? () => setEditAnswers(false) : goBackToList} aria-label="Back">
        <ArrowLeft size={16} aria-hidden />
        Back
      </Button>

      <div className={cn('flex flex-col', showAside && 'lg:grid lg:grid-cols-12 lg:items-start lg:gap-6')}>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
      <div {...(!isAudit && STICKY_HEAD)} className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3.5 sm:p-4', !isAudit && 'sticky top-0 z-20')}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="t-title font-display font-bold leading-snug text-text break-words">
              {questionView ? `${runCadenceLabel(instance)} questions, ${formatPeriodSpan(instance)}` : displayTitle(instance.title)}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="t-meta font-display text-text-muted line-clamp-2">{metaParts.join(' · ')}</p>
              <KeyDates instance={instance} />
            </div>
          </div>
          <div className="-mr-2 -mt-1 flex shrink-0 items-center gap-1">
            <StatusChip status={chipStatus} title={dueTooltip(instance, chipStatus, now)} iconOnlyOnMobile />
            {isAdminOrPC && <CardMenu name={displayTitle(instance.title)} items={manageActions} busy={resetRun.isPending} />}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 empty:hidden">
          {doneLate && <IconChip icon={Clock} tone="bg-status-progress" label="Done late" iconOnlyOnMobile />}
          {overtime && <IconChip icon={Clock} tone="bg-status-progress" label={`Overtime: ${overtime.reason}`} iconOnlyOnMobile />}
          {!(isComplete && photosOwed(instance) > 0) && (isComplete || instance.verificationStatus !== 'NOT_SUBMITTED') && (
            <ApprovalStatusChip
              status={
                finishedOnMarks ? 'SUBMITTED' : isComplete && (instance.verificationStatus === 'NOT_SUBMITTED' || instance.verificationStatus === 'REJECTED')
                  ? 'READY_TO_SUBMIT'
                  : instance.verificationStatus
              }
              label={verification.label}
              compactOnMobile
            />
          )}
          {isLocked && instance.verifiedBy && (
            <VerifiedByChip verifierName={instance.verifiedByName ?? null} compactOnMobile />
          )}
          {isLocked && instance.verifiedAt && isAdminOrPC && (
            <VerifiedAtChip timestamp={instance.verifiedAt} />
          )}
          {instance.submittedAt && instance.verificationStatus !== 'NOT_SUBMITTED' && instance.verificationStatus !== 'REJECTED' && !instance.verifiedAt && (
            <span className="hidden t-meta font-medium text-text-muted sm:inline">
              Submitted{isAdminOrPC ? ` ${formatDateTime(instance.submittedAt)}` : ''}{instance.submittedByName ? ` by ${instance.submittedByName}` : ''}
            </span>
          )}
          {isAdmin && !isAudit && (
            <div className="max-sm:hidden">
              <ChecklistScoreBreakdown definitionId={instance.definitionId} title={displayTitle(instance.title)} />
            </div>
          )}
          {filling && !isAudit && (
            <SlidingTabs
              label="Show questions"
              size="sm"
              value={show}
              options={showOptions}
              onChange={changeShow}
              className="ml-auto max-sm:hidden"
            />
          )}
        </div>

        {!isAudit && (
          <ChecklistHeadline done={done} total={total} progress={progress} overdue={overdue} isComplete={isComplete} compliance={compliance} className={cn(showAside && 'lg:hidden')} />
        )}

        {fillerCanChange && <ReviewEditBar locked={false} filling className={cn(DIVIDED, isAudit && 'max-lg:hidden')} />}

        {showCompleteAll && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
            <p className="t-meta font-display text-text-muted">
              {left} {left === 1 ? 'question is' : 'questions are'} still open.
            </p>
            <CompleteAllAction instanceId={instance.id} openCount={left} />
          </div>
        )}
      </div>

      {isAudit && <AuditScorePanel items={instance.items} done={done} total={total} />}
      {isAudit && instance.items.length > 0 && (
        <SlidingTabs label="Show questions" size="sm" fill="phone" value={show} options={showOptions} onChange={changeShow} className="self-start max-sm:self-stretch" />
      )}

      {showBanners && (
        <div className="flex flex-col gap-3">
          {completesAsHead ? (
            <HeadCompleteBanner closesAt={instance.headClosesAt} sentBack={resubmit} onFill={left > 0 ? goToNext : undefined} />
          ) : inLateWindow && (
            <LateWindowBanner instance={instance} now={now} onFill={goToNext} />
          )}

          {isMissed && !completesAsHead && (
            <NoticeBanner tone="warning" icon={Clock}>
              {isAdminOrPC ? (
                `This checklist closed at ${closedWhen} and counts as missed. You can still edit it as an admin.`
              ) : user && instance.assigneeIds.includes(user.id) ? (
                <div className="flex flex-col items-start gap-2">
                  <p>This checklist closed at {closedWhen}. You can't fill it in any more.{headCanFinishUntil || " Today's checklist is in My Checklists."}</p>
                  <Button variant="outline" size="sm" onClick={() => navigate('/checklists', { viewTransition: true })}>
                    Go to My Checklists
                  </Button>
                </div>
              ) : (
                `This checklist closed at ${closedWhen} and counts as missed. The people it was assigned to can no longer fill it in.${headCanFinishUntil}`
              )}
            </NoticeBanner>
          )}

          {notYetOpen && (
            <NoticeBanner tone="neutral" icon={Clock}>
              {instanceOpensOnLaterDay(instance, now) ? `This checklist opens on ${instanceOpensOnLaterDay(instance, now)}. You can see it early, but it can only be filled from then.` : `This checklist opens at ${instance.opensTime}. Items can't be ticked off before then.`}
            </NoticeBanner>
          )}

          {instance.verificationStatus === 'PENDING_APPROVAL' && (
            <NoticeBanner tone="info" icon={ShieldQuestion}>
              Submitted{instance.submittedByName ? ` by ${instance.submittedByName}` : ''}{isAdminOrPC && instance.submittedAt ? ` on ${formatDateTime(instance.submittedAt)}` : ''}. {instance.approvalStage === 'HOD' ? 'With the department head now. After they approve, PC gives the final OK.' : instance.hodApprovedAt ? 'The department head approved it. Waiting for the final OK from PC.' : 'Waiting for approval from PC.'}
              {filledItAsHead && !isMine && ' You completed it for your team, so someone else approves it.'}
              {isHeadViewer && !reviewsThis && !isMine && !filledItAsHead && ' You can see it because it is your team\'s checklist. Only the reviewer picked on it can approve it.'}
              {changeAnswers}
            </NoticeBanner>
          )}

          {finishedOnMarks && (
            <NoticeBanner tone="success" icon={ClipboardCheck}>
              Submitted{instance.submittedByName ? ` by ${instance.submittedByName}` : ''}{isAdminOrPC && instance.submittedAt ? ` on ${formatDateTime(instance.submittedAt)}` : ''}. The marks are final, no approval needed.
              {changeAnswers}
            </NoticeBanner>
          )}

          {instance.verificationStatus === 'NOT_SUBMITTED' && verificationNote && (
            <NoticeBanner tone="danger" icon={CornerUpLeft}>
              <span className="font-semibold">Taken back by the admin: </span>{verificationNote}
              <span className="block mt-0.5 text-text-secondary">Answer it again, then tap Submit.</span>
            </NoticeBanner>
          )}

          {instance.verificationStatus === 'APPROVED' && (
            <VerificationNoteBanner note={verificationNote} approved verifiedBy={instance.verifiedByName ?? null} verifiedAt={isAdminOrPC ? instance.verifiedAt : null} />
          )}

          {instance.verificationStatus === 'REJECTED' && (
            <SendBackSummary instance={instance} now={now} showLockNote={!!sentBackId && canWork} onGoTo={goToItem} />
          )}
        </div>
      )}

          {instance.items.length === 0 && (
            <EmptyState
              icon={ListTodo}
              title="No questions in this checklist"
              description={isAdminOrPC ? 'Add questions to the template. New runs pick them up.' : 'There is nothing to fill in here. Ask your coordinator if that looks wrong.'}
              action={isAdminOrPC ? { label: 'Edit template', icon: Pencil, onClick: () => navigate(`/admin/scheduled-checklists/builder/${instance.definitionId}`, { viewTransition: true }) } : undefined}
            />
          )}

          <CorrectionRoundContext.Provider value={sentBackAtOf(instance)}>
          <AuditRunContext.Provider value={isAudit}>
            <div className={cn('flex flex-col gap-3', !showAside && shownItems.length > 1 && 'xl:grid xl:grid-cols-2 xl:items-start')}>
              {show === 'left' && shownItems.length === 0 && (
                <div className={cn(PANEL_CLASS, 'flex items-center gap-3 p-4')}>
                  <CheckCheck className="size-5 text-success shrink-0" aria-hidden />
                  <p className="t-card font-display font-semibold text-text">Every question is answered.{canSubmit ? ' Submit it below.' : ''}</p>
                </div>
              )}
              {(show === 'full' || show === 'cut') && shownItems.length === 0 && (
                <p className={cn(PANEL_CLASS, 'p-4 t-card font-display font-semibold text-text')}>{NO_MARKS_TEXT[show]}</p>
              )}
              {shownItems.map((item, index) => {
                const heading = isAudit ? sectionStarting(item, shownItems[index - 1], sections) : null;
                return (
                  <Fragment key={item.id}>
                    {heading && <AuditSectionHeading section={heading} />}
                    <SmoothItem active={show !== 'all' && show !== 'one'}>
                      <DetailItemRow
                        item={item}
                        number={instance.items.indexOf(item) + 1}
                        instanceId={instanceId}
                        canWork={canWork}
                        isLocked={answersLocked}
                        currentUserId={user?.id}
                        overdue={overdue}
                        canWaive={canWaive}
                      />
                    </SmoothItem>
                  </Fragment>
                );
              })}
            </div>
          </AuditRunContext.Provider>
          </CorrectionRoundContext.Provider>

          {show === 'one' && instance.items.length > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button variant="outline" size="md" disabled={currentIndex <= 0} onClick={() => setOneIndex(currentIndex - 1)} className="pointer-coarse:h-11">
                <ArrowLeft size={16} aria-hidden />
                Back
              </Button>
              <span className="t-meta font-display font-semibold tabular-nums text-text-secondary">Question {currentIndex + 1} of {instance.items.length}</span>
              <Button variant="primary" size="md" disabled={currentIndex >= lastIndex} onClick={() => setOneIndex(currentIndex + 1)} className="pointer-coarse:h-11">
                Next
                <ArrowDown size={16} className="-rotate-90" aria-hidden />
              </Button>
            </div>
          )}

          {canStartOver && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-surface px-3.5 py-2.5">
              <p className="min-w-0 flex-1 t-meta font-display text-text-muted">Made a mistake? Change any answer, tap Undo, or start over.</p>
              <Button
                variant="outline"
                size="sm"
                className="h-11 shrink-0 text-danger hover:border-danger/40 hover:text-danger sm:h-9"
                disabled={resetRun.isPending}
                isLoading={resetRun.isPending}
                onClick={() => void resetRun.run(instance, true)}
              >
                {!resetRun.isPending && <RotateCcw size={14} aria-hidden />}
                Start over
              </Button>
            </div>
          )}

          {filling && (
            <FillBottomBar
              progress={fillProgress}
              canSubmit={canSubmit}
              resubmit={resubmit}
              submit={submit}
              onNext={left > 0 ? goToNext : undefined}
              onGoToPhoto={goToPhoto}
              late={lateChip}
              selfCompleteAll={showSelfCompleteAll ? <SelfCompleteAllAction instanceId={instance.id} openCount={left} onDone={goBackToList} /> : undefined}
              autoSubmitAt={autoSubmitAt}
              canUndo={isAudit && fillerCanChange}
            />
          )}

        </div>

        {showAside && (
          <FillAside
            title="Your progress"
            progress={fillProgress}
            completion={progress}
            isComplete={isComplete}
            compliance={isAudit ? null : compliance}
            late={lateChip}
            canSubmit={canSubmit}
            resubmit={resubmit}
            submit={submit}
            onNext={filling && left > 0 ? goToNext : undefined}
            onGoToPhoto={goToPhoto}
            selfCompleteAll={showSelfCompleteAll ? <SelfCompleteAllAction instanceId={instance.id} openCount={left} onDone={goBackToList} /> : undefined}
            autoSubmitAt={autoSubmitAt}
          />
        )}
      </div>
    </div>
    {isAdminOrPC && (
      <RunActivityDialog open={activityOpen} onClose={() => setActivityOpen(false)} instanceId={instance.id} items={instance.items} />
    )}
    </PhotoRemovalProvider>
    </FillerCanChangeContext.Provider>
    </ReviewEditsProvider>
  );
};
