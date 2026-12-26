import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useConfirm } from '@/components/confirmDialog';
import { errorMessage } from '../../../../lib/queryHelpers';
import { displayTitle } from '../../checklistDisplay';
import { useSubmitChecklistInstanceMutation } from '../../hook';
import { isPointsScored } from '../../pointsScore';
import type { ChecklistInstance } from '../../../../api/checklistInstances';

export type SubmitSummary = { title: string; description: string };

/** What the person is asked before a run goes in, and what happens to it next. */
export const submitSummaryOf = (run: Pick<ChecklistInstance, 'title' | 'items' | 'scoringMode'>): SubmitSummary => {
  const na = run.items.filter((i) => i.isNotApplicable).length;
  const answered = run.items.length - na;
  const next = isPointsScored(run) ? 'Its marks are final once it is sent in.' : 'It goes to its reviewers for approval.';
  return {
    title: `Submit "${displayTitle(run.title)}"?`,
    description: `${answered} ${answered === 1 ? 'question' : 'questions'} answered${na ? `, ${na} not applicable` : ''}. ${next} You have 30 minutes to take it back yourself if you spot a mistake.`,
  };
};

/** onSubmitted defaults to going back to My Checklists; a page that already lists the run, or a head's team run, passes its own. */
export const useSubmitRun = (instanceId: string, summary?: () => SubmitSummary, onSubmitted?: () => void, isAudit = false) => {
  const submit = useSubmitChecklistInstanceMutation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { mutate } = submit;
  const send = useCallback(async () => {
    if (summary) {
      const { title, description } = summary();
      const ok = await confirm({ title, description, confirmLabel: 'Submit', cancelLabel: 'Check again' });
      if (!ok) return;
    }
    mutate(instanceId, { onSuccess: onSubmitted ?? (() => navigate('/checklists', { viewTransition: true })) });
  }, [mutate, instanceId, navigate, confirm, summary, onSubmitted]);
  return {
    send,
    /** An audit finishes when it is sent in; everything else goes for approval. */
    label: isAudit ? 'Submit audit' : 'Submit for approval',
    pending: submit.isPending,
    failed: submit.isError && !submit.isPending,
    errorText: errorMessage(submit.error, "Couldn't reach the server."),
  };
};

export type SubmitRun = ReturnType<typeof useSubmitRun>;
