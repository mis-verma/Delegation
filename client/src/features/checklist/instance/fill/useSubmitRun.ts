import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useConfirm } from '@/components/confirmDialog';
import { errorMessage } from '../../../../lib/queryHelpers';
import { useSubmitChecklistInstanceMutation } from '../../hook';

export type SubmitSummary = { title: string; description: string };

/** onSubmitted defaults to going back to My Checklists; a page that already lists the run, or a head's team run, passes its own. */
export const useSubmitRun = (instanceId: string, summary?: () => SubmitSummary, onSubmitted?: () => void) => {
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
    pending: submit.isPending,
    failed: submit.isError && !submit.isPending,
    errorText: errorMessage(submit.error, "Couldn't reach the server."),
  };
};

export type SubmitRun = ReturnType<typeof useSubmitRun>;
