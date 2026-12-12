import { memo, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { Send } from 'lucide-react';
import { Button, PANEL_CLASS, Skeleton } from '../../../components';
import { cn } from '@/lib/utils';
import { haptic } from '../../../lib/haptics';
import { useNow } from '../../../lib/useNow';
import { useAuth } from '../../../context/AuthContext';
import { useChecklistInstanceQuery } from '../hook';
import { displayTitle, formatDateTime, getInstanceView, instanceDeadline, isInstanceEnded, isInstanceNotYetOpen, type InstanceView } from '../checklistDisplay';
import { DetailItemRow } from './ChecklistDetailItemRow';
import { CompletedGroup } from './CompletedGroup';
import { FillerCanChangeContext } from './useCanReopen';
import { PhotoRemovalProvider, isSubmittedStatus } from './PhotoRemovalContext';
import { CorrectionRoundContext, sentBackAtOf } from './correctionRound';
import { ItemSourceContext, type ItemSource } from './itemSource';
import { canWaiveRun } from './canWaive';
import { photosMissingOf } from './fill/fillProgress';
import { useSubmitRun } from './fill/useSubmitRun';
import { AutoSubmitNote } from './ChecklistSubmitBar';
import { autoSubmitAtOf } from './autoSubmit';
import type { ChecklistInstance, ChecklistVerificationStatus } from '../../../api/checklistInstances';

// The phone feed for one cadence tab: every question of every listed run, answered in place. Each card names its
// checklist instead of sitting inside it. Anything the feed does not cover (taking a submission back, reviewing)
// stays on the run page.

const FILLABLE: ReadonlySet<ChecklistVerificationStatus> = new Set(['NOT_SUBMITTED', 'REJECTED']);
const NO_PICK = () => undefined;

type DetailRule = (run: ChecklistInstance, view: InstanceView) => string | null;
const DETAIL_RULES: readonly DetailRule[] = [
  (_, view) => (view.inLateWindow && view.lateUntil ? `Overdue, fill by ${view.lateUntil}` : null),
  (run, view) => (view.isComplete ? null : `Due ${formatDateTime(new Date(instanceDeadline(run)).toISOString())}`),
  (_, view) => view.verification.label,
];
const sourceDetail = (run: ChecklistInstance, view: InstanceView) =>
  DETAIL_RULES.reduce<string | null>((found, rule) => found ?? rule(run, view), null) ?? undefined;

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
          <Send size={15} strokeWidth={2.25} />
        </span>
        <p className="min-w-0 flex-1 t-card font-display font-semibold leading-snug text-text break-words">
          {displayTitle(run.title)} is ready{resubmit ? ' to send again' : ''}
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
const FeedRun = memo(({ seed, updatedAt }: { seed: ChecklistInstance; updatedAt: number }) => {
  const { user } = useAuth();
  const now = useNow();
  const { data } = useChecklistInstanceQuery(seed.id, { data: seed, updatedAt });
  const run = data ?? seed;
  const view = getInstanceView(run, now);
  const isMine = !!user && run.assigneeIds.includes(user.id);
  const isAdminOrPC = user?.role === 'ADMIN' || user?.role === 'PC';
  const isMissed = run.isMissed === true || isInstanceEnded(run, now);
  const canWork = FILLABLE.has(run.verificationStatus) && !isInstanceNotYetOpen(run) && (isAdminOrPC || (isMine && !isMissed));
  const canSubmit = canWork && (isMine || user?.role === 'ADMIN') && view.isComplete && photosMissingOf(run.items).count === 0;
  const detail = sourceDetail(run, view);
  const source = useMemo<ItemSource>(() => ({ title: displayTitle(run.title), detail }), [run.title, detail]);

  return (
    <FillerCanChangeContext.Provider value={isMine && run.verificationStatus === 'NOT_SUBMITTED' && canWork}>
      <PhotoRemovalProvider value={!isSubmittedStatus(run.verificationStatus)}>
        <CorrectionRoundContext.Provider value={sentBackAtOf(run)}>
          <ItemSourceContext.Provider value={source}>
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
            {canSubmit && <SubmitRunBar run={run} />}
          </ItemSourceContext.Provider>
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
}

const questionCount = (runs: readonly ChecklistInstance[]) => runs.reduce((sum, run) => sum + run.items.length, 0);

export const ChecklistQuestionFeed = ({ pending, done, updatedAt, doneOpen, onToggleDone }: ChecklistQuestionFeedProps) => (
  <div className="flex flex-col gap-6">
    {pending.length > 0 && (
      <section aria-label="Questions to answer" className="flex flex-col gap-3">
        {pending.map((run) => <FeedRun key={run.id} seed={run} updatedAt={updatedAt} />)}
      </section>
    )}
    {done.length > 0 && (
      <CompletedGroup
        id="my-checklists-answered"
        count={questionCount(done)}
        total={questionCount(pending) + questionCount(done)}
        hint="Questions from finished checklists"
        open={doneOpen}
        onToggle={onToggleDone}
        bodyClassName="flex flex-col gap-3"
      >
        {done.map((run) => <FeedRun key={run.id} seed={run} updatedAt={updatedAt} />)}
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
