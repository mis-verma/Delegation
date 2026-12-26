import { memo, useCallback } from 'react';
import { toast } from 'sonner';
import { AlarmClock, Clock, ListRestart, Send, type LucideIcon } from 'lucide-react';
import { Button, PANEL_CLASS, Skeleton } from '../../../components';
import { cn } from '@/lib/utils';
import { haptic } from '../../../lib/haptics';
import { useNow } from '../../../lib/useNow';
import { useAuth } from '../../../context/AuthContext';
import { useChecklistInstanceQuery } from '../hook';
import { displayTitle, formatShortDue, getInstanceView, instanceDeadline, isInstanceEnded, isInstanceNotYetOpen, runCadenceLabel, type InstanceView } from '../checklistDisplay';
import { DetailItemRow } from './ChecklistDetailItemRow';
import { CompletedGroup } from './CompletedGroup';
import { FillerCanChangeContext } from './useCanReopen';
import { PhotoRemovalProvider, isSubmittedStatus } from './PhotoRemovalContext';
import { CorrectionRoundContext, sentBackAtOf } from './correctionRound';
import { runHasResponses, useResetRun } from './useResetRun';
import { canWaiveRun } from './canWaive';
import { photosMissingOf } from './fill/fillProgress';
import { PhotosMissingBadge } from './fill/FillBottomBar';
import { AuditRunContext } from './itemNumber';
import { focusRow } from './focusRow';
import { isPointsScored } from '../pointsScore';
import { useSubmitRun } from './fill/useSubmitRun';
import { AutoSubmitNote } from './ChecklistSubmitBar';
import { autoSubmitAtOf } from './autoSubmit';
import type { ChecklistInstance, ChecklistVerificationStatus } from '../../../api/checklistInstances';

// The phone feed for one cadence tab: every question of every listed run, answered in place under one short header
// per run (name, due, progress, Start over). Anything the feed does not cover (taking a submission back, reviewing)
// stays on the run page.

const FILLABLE: ReadonlySet<ChecklistVerificationStatus> = new Set(['NOT_SUBMITTED', 'REJECTED']);
const NO_PICK = () => undefined;

/** The one short status a run header shows: late window first, then the due time, then the review state. */
const runStatusOf = (run: ChecklistInstance, view: InstanceView, now: number): { icon: LucideIcon; text: string; late?: boolean } => {
  if (view.inLateWindow) return { icon: AlarmClock, text: view.lateUntil ? `Late, by ${view.lateUntil}` : 'Late', late: true };
  if (!view.isComplete) return { icon: Clock, text: `Due ${formatShortDue(instanceDeadline(run), now)}` };
  return { icon: view.verification.icon, text: view.verification.label };
};

interface RunHeaderProps {
  run: ChecklistInstance;
  view: InstanceView;
  now: number;
  title: string;
  canStartOver: boolean;
  ownRun: boolean;
}

/** One line per run in the feed: name, due, progress and Start over, so the questions below need not repeat them. */
const RunHeader = ({ run, view, now, title, canStartOver, ownRun }: RunHeaderProps) => {
  const resetRun = useResetRun();
  const status = runStatusOf(run, view, now);
  return (
    <div className="flex items-center gap-2 px-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="line-clamp-2 t-card font-display font-bold leading-snug text-text break-words">{title}</h3>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 t-meta font-display font-medium text-text-muted">
          <span className={cn('flex items-center gap-1', status.late && 'font-semibold text-warning')}>
            <status.icon className="size-3.5 shrink-0" aria-hidden />
            {status.text}
          </span>
          <span className="tabular-nums" aria-label={`${view.done} of ${view.total} answered`}>{view.done}/{view.total}</span>
        </p>
      </div>
      {canStartOver && (
        <Button
          variant="ghost"
          size="sm"
          className="size-11 shrink-0 px-0 text-text-muted hover:bg-danger/10 hover:text-danger sm:w-auto sm:px-3"
          onClick={() => void resetRun.run(run, ownRun)}
          disabled={resetRun.isPending}
          isLoading={resetRun.isPending}
          aria-label={`Start over: ${title}`}
          title="Start over: clear every answer and fill it in again"
        >
          {!resetRun.isPending && <ListRestart size={16} aria-hidden />}
          <span className="max-sm:sr-only">Start over</span>
        </Button>
      )}
    </div>
  );
};

const SubmitRunBar = ({ run }: { run: ChecklistInstance }) => {
  const resubmit = run.verificationStatus === 'REJECTED';
  const summary = useCallback(() => {
    const na = run.items.filter((i) => i.isNotApplicable).length;
    const answered = run.items.length - na;
    return {
      title: `Submit "${displayTitle(run.title)}"?`,
      description: `${answered} ${answered === 1 ? 'question' : 'questions'} answered${na ? `, ${na} not applicable` : ''}. It goes to its reviewers for approval. You have 30 minutes to take it back yourself if you spot a mistake.`,
    };
  }, [run]);
  const onSubmitted = useCallback(() => {
    haptic('success');
    toast.success('Sent for approval. Open the checklist within 30 minutes to change an answer.');
  }, []);
  const submit = useSubmitRun(run.id, summary, onSubmitted);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-success/40 bg-success/[0.06] p-3">
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success text-white" aria-hidden>
          <Send size={16} strokeWidth={2.25} />
        </span>
        <p className="min-w-0 flex-1 t-card font-display font-semibold leading-snug text-text break-words">
          {resubmit ? 'Ready to send again' : 'All answered, ready to submit'}
        </p>
        <Button variant="primary" size="md" className="h-11 shrink-0" onClick={() => void submit.send()} disabled={submit.pending} isLoading={submit.pending}>
          {resubmit ? 'Resubmit' : 'Submit'}
        </Button>
      </div>
      <AutoSubmitNote at={autoSubmitAtOf(run.items)} />
      {submit.failed && <p role="alert" className="t-meta font-display font-semibold text-danger">{submit.errorText}</p>}
    </div>
  );
};

/** One run's questions. Reads the run's own cache (seeded from the list) so answers show the moment they are given. */
const FeedRun = memo(({ seed, updatedAt, hideTitle }: { seed: ChecklistInstance; updatedAt: number; hideTitle: boolean }) => {
  const { user } = useAuth();
  const now = useNow();
  const { data } = useChecklistInstanceQuery(seed.id, { data: seed, updatedAt });
  const run = data ?? seed;
  const view = getInstanceView(run, now);
  const isMine = !!user && run.assigneeIds.includes(user.id);
  const isAdminOrPC = user?.role === 'ADMIN' || user?.role === 'PC';
  const isMissed = run.isMissed === true || isInstanceEnded(run, now);
  const canWork = FILLABLE.has(run.verificationStatus) && !isInstanceNotYetOpen(run) && (isAdminOrPC || (isMine && !isMissed));
  const photosMissing = photosMissingOf(run.items);
  const canSubmit = canWork && (isMine || user?.role === 'ADMIN') && view.isComplete && photosMissing.count === 0;
  const fillerCanChange = isMine && run.verificationStatus === 'NOT_SUBMITTED' && canWork;
  // Same rule as the run page: Admin/PC reset any run, the person filling it starts their own run over before submitting.
  const canStartOver = (isAdminOrPC || fillerCanChange) && runHasResponses(run);
  const title = hideTitle ? `${runCadenceLabel(run)} questions` : displayTitle(run.title);

  return (
    <FillerCanChangeContext.Provider value={fillerCanChange}>
      <PhotoRemovalProvider value={!isSubmittedStatus(run.verificationStatus)}>
        <CorrectionRoundContext.Provider value={sentBackAtOf(run)}>
          <section aria-label={title} className="flex flex-col gap-2">
            <RunHeader run={run} view={view} now={now} title={title} canStartOver={canStartOver} ownRun={!isAdminOrPC} />
            <AuditRunContext.Provider value={isPointsScored(run)}>
            {run.items.map((item) => (
              <DetailItemRow
                key={item.id}
                item={item}
                instanceId={run.id}
                canWork={canWork}
                isLocked={run.verificationStatus === 'APPROVED'}
                currentUserId={user?.id}
                overdue={view.overdue}
                selecting={false}
                picked={false}
                onTogglePicked={NO_PICK}
                canWaive={canWaiveRun(user, run)}
              />
            ))}
            </AuditRunContext.Provider>
            {canWork && <PhotosMissingBadge missing={photosMissing} onGoTo={focusRow} className="w-full justify-center" />}
            {canSubmit && <SubmitRunBar run={run} />}
          </section>
        </CorrectionRoundContext.Provider>
      </PhotoRemovalProvider>
    </FillerCanChangeContext.Provider>
  );
});
FeedRun.displayName = 'FeedRun';

interface ChecklistQuestionFeedProps {
  pending: readonly ChecklistInstance[];
  done: readonly ChecklistInstance[];
  /** When the list these runs came from was loaded, so their seeded caches age with it. */
  updatedAt: number;
  doneOpen: boolean;
  onToggleDone: () => void;
  /** The person sees questions, not checklist names (Admin/PC switch per person). */
  hideTitles?: boolean;
}

const questionCount = (runs: readonly ChecklistInstance[]) => runs.reduce((sum, run) => sum + run.items.length, 0);

export const ChecklistQuestionFeed = ({ pending, done, updatedAt, doneOpen, onToggleDone, hideTitles = false }: ChecklistQuestionFeedProps) => (
  <div className="flex flex-col gap-6">
    {pending.length > 0 && (
      <div aria-label="Questions to answer" className="flex flex-col gap-5">
        {pending.map((run) => <FeedRun key={run.id} seed={run} updatedAt={updatedAt} hideTitle={hideTitles} />)}
      </div>
    )}
    {done.length > 0 && (
      <CompletedGroup
        id="my-checklists-answered"
        count={questionCount(done)}
        total={questionCount(pending) + questionCount(done)}
        hint="Questions from finished checklists"
        open={doneOpen}
        onToggle={onToggleDone}
        bodyClassName="flex flex-col gap-5"
      >
        {done.map((run) => <FeedRun key={run.id} seed={run} updatedAt={updatedAt} hideTitle={hideTitles} />)}
      </CompletedGroup>
    )}
  </div>
);

export const FeedSkeleton = () => (
  <div className="flex flex-col gap-3" aria-hidden>
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3.5')}>
        <div className="flex items-start gap-3">
          <Skeleton className="size-6 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);
