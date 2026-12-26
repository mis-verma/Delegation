import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Pencil, Undo2 } from 'lucide-react';
import { Button } from '../../../components';
import type { ChecklistInstance } from '../../../api/checklistInstances';
import { DecidedFooter } from '../../verification/DecidedFooter';
import { approveRun, rejectRun, sendBackRun, type ItemRemark } from '../../verification/decisionRequests';
import { ReviewPane, type SendBackPayload } from '../../verification/ReviewPane';
import { useChecklistRows, useQueueLookups } from '../../verification/useChecklistQueue';
import { useDeferredDecisions, type DecisionRequest } from '../../verification/useDeferredDecisions';
import { useRefreshAfterDecision } from '../../verification/useRefreshAfterDecision';
import type { ReviewDraft } from '../../verification/useReviewDraft';
import type { ChecklistRow } from '../../verification/verificationModel';

interface RunReviewProps {
  instance: ChecklistInstance;
  draft: ReviewDraft;
  /** It is this viewer's turn to approve it or send it back. */
  canDecide: boolean;
  onDecided: () => void;
  /** Left out when the viewer may not change the answers. */
  onEditAnswers?: () => void;
  menu?: ReactNode;
}

/** A submitted run on its own page, in the same review as the approval queue. */
export const RunReview = ({ instance, draft, canDecide, onDecided, onEditAnswers, menu }: RunReviewProps) => {
  const [row] = useChecklistRows(useMemo(() => [instance], [instance]), useQueueLookups());
  const refresh = useRefreshAfterDecision();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const afterSaved = useCallback(async (request: DecisionRequest) => {
    await refresh(request);
    if (mounted.current) onDecided();
  }, [refresh, onDecided]);
  const { heldIds, schedule, undo } = useDeferredDecisions({ afterSaved });

  const approve = useCallback(({ id, instance: run }: ChecklistRow, itemRemarks?: ItemRemark[]) => {
    schedule({ id, kind: 'checklist', verb: 'Approved', label: run.title, run: approveRun(id, itemRemarks) });
  }, [schedule]);
  const { reset } = draft;
  const sendBack = useCallback(({ id, instance: run }: ChecklistRow, { itemIds, note, fixByHours, photoOnlyItemIds }: SendBackPayload) => {
    reset();
    schedule({
      id,
      kind: 'checklist',
      verb: 'Sent back',
      label: run.title,
      run: itemIds.length ? sendBackRun(id, itemIds, note, fixByHours, photoOnlyItemIds) : rejectRun(id, note, fixByHours),
    });
  }, [schedule, reset]);

  const footer = heldIds.has(instance.id) ? (
    <div className="flex w-full items-center justify-between gap-3" role="status">
      <p className="t-meta font-display text-text-secondary">Saving your decision in a few seconds.</p>
      <Button variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11" onClick={() => undo(instance.id)}>
        <Undo2 size={16} aria-hidden />
        Undo
      </Button>
    </div>
  ) : canDecide ? undefined : (
    <DecidedFooter instance={instance}>
      {onEditAnswers && (
        <Button size="sm" variant="outline" className="pointer-coarse:h-11" onClick={onEditAnswers}>
          <Pencil size={16} aria-hidden />
          Edit answers
        </Button>
      )}
    </DecidedFooter>
  );

  return <ReviewPane row={row} draft={draft} readOnly={!canDecide} heading="h1" menu={menu} footer={footer} onApprove={approve} onSendBack={sendBack} />;
};
