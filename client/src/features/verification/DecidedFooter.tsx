import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button, useConfirm } from '../../components';
import type { ChecklistInstance } from '../../api/checklistInstances';
import { formatDateTime } from '../checklist/checklistDisplay';
import { useReopenApprovalMutation } from '../checklist/hook';
import { useCanReopen } from '../checklist/instance/useCanReopen';
import { responseStateOf } from './responseState';
import { StateTag } from './StateTag';

interface DecidedFooterProps {
  instance: ChecklistInstance;
  onReopened?: () => void;
  /** Buttons beside Reopen. */
  children?: ReactNode;
}

/** Stands where Approve and Send back would: what was decided, by whom and when. */
export const DecidedFooter = ({ instance, onReopened, children }: DecidedFooterProps) => {
  const state = responseStateOf(instance);
  const canReopen = useCanReopen() && state === 'approved';
  const confirm = useConfirm();
  const { mutate, isPending } = useReopenApprovalMutation();
  const decided = state === 'approved' || state === 'sent_back';
  const line = state === 'submitted'
    ? [instance.submittedByName && `by ${instance.submittedByName}`, instance.submittedAt && formatDateTime(instance.submittedAt)].filter(Boolean).join(' · ')
    : decided ? [instance.verifiedByName && `by ${instance.verifiedByName}`, instance.verifiedAt && formatDateTime(instance.verifiedAt)].filter(Boolean).join(' · ') : '';

  const reopen = async () => {
    const ok = await confirm({
      title: 'Reopen this approval?',
      description: `"${instance.title}" goes back to the waiting list so it can be reviewed again.`,
      confirmLabel: 'Reopen',
    });
    if (ok) mutate(instance.id, { onSuccess: onReopened });
  };

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <p className="flex min-w-0 items-center gap-2 t-meta font-display text-text-muted">
        <StateTag state={state} />
        <span className="min-w-0">{line}</span>
      </p>
      <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-1 empty:hidden">
        {canReopen && (
          <Button size="sm" variant="outline" className="pointer-coarse:h-11" isLoading={isPending} onClick={() => void reopen()}>
            {!isPending && <RotateCcw size={16} aria-hidden />}
            Reopen
          </Button>
        )}
        {children}
      </div>
    </div>
  );
};
