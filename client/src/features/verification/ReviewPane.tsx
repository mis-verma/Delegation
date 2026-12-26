import { memo, startTransition, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CornerUpLeft, MessageSquarePlus, Ticket } from 'lucide-react';
import { Button, IconChip, Modal, PANEL_CLASS, SlidingTabs, VerificationNoteBanner } from '../../components';
import { cn } from '@/lib/utils';
import { useAuth } from '../../context/AuthContext';
import { itemFlags } from '../checklist/instance/reviewFlags';
import { DetailItemRow } from '../checklist/instance/ChecklistDetailItemRow';
import { PhotoReviewContext } from '../checklist/instance/photoReviewContext';
import { canWaiveRun } from '../checklist/instance/canWaive';
import { answerRightsOf } from '../checklist/instance/answerRights';
import { ReviewEditsProvider } from '../checklist/instance/ReviewEditsProvider';
import { ReviewEditBar } from '../checklist/instance/ReviewEditBar';
import { ReviewActions } from '../checklist/instance/ReviewActions';
import { AuditSections } from '../checklist/instance/AuditScorePanel';
import { AuditRunContext } from '../checklist/instance/itemNumber';
import { NO_MARKS_TEXT, marksOptions, type MarksShow } from '../checklist/instance/marksFilter';
import { isPointsScored, markStateOf } from '../checklist/pointsScore';
import { approveLabelFor } from '../checklist/approvalStage';
import { CorrectionDialog } from './CorrectionDialog';
import { ApprovalRemarksDialog } from './ApprovalRemarksDialog';
import { PlainAnswerRow } from './PlainAnswerRow';
import { ReviewFacts } from './ReviewFacts';
import { ReviewProgress } from './ReviewProgress';
import type { ItemRemark } from './decisionRequests';
import { projectReviewScores } from './reviewScore';
import { isPlainAnswer, reviewQuestions } from './reviewQuestions';
import { sentLine } from './sentLine';
import { pickDefaults, runCorrectionItems, type CorrectionItem, type PickDefaults, type SendBackPayload } from './correctionItems';
import type { ReviewDraft } from './useReviewDraft';
import type { ChecklistRow } from './verificationModel';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

export type { SendBackPayload } from './correctionItems';

/** Questions in the first paint. The rest follow right after, so the review opens at once. */
const FIRST_QUESTIONS = 4;

const NONE: ReadonlySet<string> = new Set();
const NO_PICKS: Readonly<Record<string, string>> = {};
const ignore = () => {};

/** Runs after the question is drawn again as a line or a card, so the keyboard stays where the reviewer is. */
const focusQuestion = (id: string, scroll = false) => requestAnimationFrame(() => {
  const el = document.getElementById(`item-${id}`);
  if (scroll) el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el?.focus({ preventScroll: true });
});

interface BodyProps {
  row: ChecklistRow;
  picked: Readonly<Record<string, string>>;
  pickedSet: ReadonlySet<string>;
  photoOnlySet: ReadonlySet<string>;
  looksRightSet: ReadonlySet<string>;
  onTogglePicked: (itemId: string) => void;
  onPickWith: (itemId: string, defaults: PickDefaults) => void;
  onToggleLooksRight: (itemId: string) => void;
  onTogglePhotoOnly: (itemId: string) => void;
  onItemNote: (itemId: string, note: string) => void;
  /** Nothing left to decide: the answers show as they are, without the review buttons. */
  readOnly?: boolean;
}

const ReviewPaneBody = memo(function ReviewPaneBody({ row, picked, pickedSet, photoOnlySet, looksRightSet, onTogglePicked, onPickWith, onToggleLooksRight, onTogglePhotoOnly, onItemNote, readOnly = false }: BodyProps) {
  const { instance, risk } = row;
  const { user } = useAuth();
  const rights = answerRightsOf(user?.role);
  // An admin or PC reviewing someone else's run answers it here, the same as on the run's own
  // page. Everyone else reviews read-only and sends questions back instead.
  const canSetAnswers = !readOnly && rights.liveWhileReviewing && instance.verificationStatus === 'PENDING_APPROVAL';
  const canWaive = canWaiveRun(user, instance);
  const canRaiseTicket = !readOnly && !instance.assigneeIds.includes(user?.id ?? '');
  const isAudit = isPointsScored(instance);
  const { items } = instance;
  const correctionById = useMemo(() => new Map<string, CorrectionItem>(runCorrectionItems(items).map((c) => [c.id, c])), [items]);
  const { ordered, toCheck } = useMemo(() => reviewQuestions(items), [items]);
  // Read once when the review opens: a question that is fixed here stays open while the reviewer is on it.
  const [plainAtOpen] = useState<ReadonlySet<string>>(() => new Set(ordered.filter(isPlainAnswer).map((i) => i.id)));
  const [openedIds, setOpenedIds] = useState(NONE);
  const [settled, setSettled] = useState(false);
  const [show, setShow] = useState<'all' | MarksShow>('all');
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setSettled(true)));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Every question keeps its place. One that needs nothing more is a single line; a tap opens it again.
  const isOpen = (item: ChecklistInstanceItem) => pickedSet.has(item.id) || openedIds.has(item.id)
    || (!looksRightSet.has(item.id) && !(plainAtOpen.has(item.id) && isPlainAnswer(item)));
  const openQuestion = useCallback((id: string) => {
    setOpenedIds((prev) => new Set(prev).add(id));
    focusQuestion(id);
  }, []);
  const toggleLooksRight = useCallback((id: string) => {
    setOpenedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    onToggleLooksRight(id);
    focusQuestion(id);
  }, [onToggleLooksRight]);

  const jumpTo = (id: string | undefined) => (id ? () => { setShow('all'); focusQuestion(id, true); } : undefined);
  const { firstUnanswered, firstWrong, firstNoPhoto } = useMemo(() => ({
    firstUnanswered: toCheck.find((i) => !i.isDone && !i.isNotApplicable)?.id,
    firstWrong: toCheck.find((i) => itemFlags(i).bad)?.id,
    firstNoPhoto: toCheck.find((i) => itemFlags(i).missingPhotos)?.id,
  }), [toCheck]);

  const togglePicked = useCallback((itemId: string) => {
    if (pickedSet.has(itemId)) {
      onTogglePicked(itemId);
      return;
    }
    const correction = correctionById.get(itemId);
    if (correction) onPickWith(itemId, pickDefaults(correction));
    else onTogglePicked(itemId);
  }, [pickedSet, correctionById, onTogglePicked, onPickWith]);

  const renderQuestion = (item: ChecklistInstanceItem, number: number) => (isOpen(item) ? (
    <DetailItemRow
      key={item.id}
      item={item}
      number={number}
      fadeLocked={false}
      instanceId={instance.id}
      canWork={canSetAnswers}
      isLocked={!canSetAnswers}
      currentUserId={user?.id}
      overdue={false}
      selecting={!readOnly}
      picked={pickedSet.has(item.id)}
      onTogglePicked={togglePicked}
      looksRight={looksRightSet.has(item.id)}
      onToggleLooksRight={toggleLooksRight}
      photoOnly={photoOnlySet.has(item.id)}
      onTogglePhotoOnly={onTogglePhotoOnly}
      canWaive={canWaive}
      canRaiseTicket={canRaiseTicket}
      note={picked[item.id] ?? ''}
      onNoteChange={onItemNote}
    />
  ) : <PlainAnswerRow item={item} number={number} looksRight={looksRightSet.has(item.id)} onOpen={openQuestion} />);

  return (
    <PhotoReviewContext.Provider value={!readOnly && instance.verificationStatus === 'PENDING_APPROVAL' ? { kind: 'run', ownerId: instance.id } : null}>
      <ReviewEditsProvider instanceId={instance.id} items={items} enabled={canSetAnswers} canUnanswer={rights.unanswer}>
      <div className="flex flex-col gap-4">
        <ReviewFacts
          id={`review-summary-${instance.id}`}
          risk={risk}
          items={items}
          audit={isAudit}
          onUnanswered={jumpTo(firstUnanswered)}
          onWrong={jumpTo(firstWrong)}
          onNoPhoto={jumpTo(firstNoPhoto)}
        />

        {readOnly && <VerificationNoteBanner note={instance.verificationNote} approved={instance.verificationStatus === 'APPROVED'} />}

        {isAudit && <AuditSections items={items} />}

        {(risk.sentBackTimes > 0 || risk.ticketsRaised > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {risk.sentBackTimes > 0 && (
              <IconChip
                icon={CornerUpLeft}
                tone="bg-alert"
                label={risk.sentBackTimes === 1 ? 'Sent back once' : `Sent back ${risk.sentBackTimes} times`}
                title="Total times questions in this run were sent back"
              />
            )}
            {risk.ticketsRaised > 0 && (
              <IconChip icon={Ticket} tone="bg-alert" label={risk.ticketsRaised === 1 ? '1 ticket raised' : `${risk.ticketsRaised} tickets raised`} />
            )}
          </div>
        )}

        {canSetAnswers && (
          <ReviewEditBar locked={false} filling className="rounded-xl border border-border/60 bg-surface-hover/30 px-3 py-2" />
        )}

        {isAudit && (
          <SlidingTabs label="Show questions" size="sm" fill="phone" value={show} options={[{ value: 'all', label: `All ${items.length}` }, ...marksOptions(items)]} onChange={setShow} className="self-start max-sm:self-stretch" />
        )}

        <AuditRunContext.Provider value={isAudit}>
        <ol className="flex flex-col gap-2" aria-label="Questions">
          {(settled ? ordered : ordered.slice(0, FIRST_QUESTIONS)).map((item, index) => (show === 'all' || markStateOf(item) === show) && (
            <li key={item.id}>{renderQuestion(item, index + 1)}</li>
          ))}
        </ol>
        {show !== 'all' && !ordered.some((item) => markStateOf(item) === show) && <p className="t-card text-text-muted">{NO_MARKS_TEXT[show]}</p>}
        </AuditRunContext.Provider>
      </div>
      </ReviewEditsProvider>
    </PhotoReviewContext.Provider>
  );
});

/** The same layout for a run that is already decided, or that waits for someone else. */
export const ReadOnlyReview = ({ row }: { row: ChecklistRow }) => (
  <ReviewPaneBody
    readOnly
    row={row}
    picked={NO_PICKS}
    pickedSet={NONE}
    photoOnlySet={NONE}
    looksRightSet={NONE}
    onTogglePicked={ignore}
    onPickWith={ignore}
    onToggleLooksRight={ignore}
    onTogglePhotoOnly={ignore}
    onItemNote={ignore}
  />
);

interface FooterProps {
  row: ChecklistRow;
  /** On where the A and S keys decide. */
  showKeys?: boolean;
  draft: ReviewDraft;
  onApprove: (row: ChecklistRow, itemRemarks?: ItemRemark[]) => void;
  onSendBack: (row: ChecklistRow, payload: SendBackPayload) => void;
}

const ReviewPaneFooter = memo(function ReviewPaneFooter({ row, draft, onApprove, onSendBack, showKeys = false }: FooterProps) {
  const { user } = useAuth();
  const [remarking, setRemarking] = useState(false);
  const { items } = row.instance;
  const { pickedIds, pickedSet, looksRightSet } = draft;
  const corrections = useMemo(() => runCorrectionItems(items), [items]);
  const scores = useMemo(() => projectReviewScores(row.instance, pickedSet), [row.instance, pickedSet]);
  const toCheck = useMemo(() => reviewQuestions(items).toCheck, [items]);
  const checked = toCheck.reduce((n, i) => n + (pickedSet.has(i.id) || looksRightSet.has(i.id) ? 1 : 0), 0);
  const approveLabel = approveLabelFor(user?.role, row.instance);

  return (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 items-center gap-3 sm:flex-1">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <ReviewProgress scores={scores} picked={pickedIds.length} toCheck={toCheck.length} checked={checked} />
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="shrink-0 sm:ml-auto pointer-coarse:h-11"
          disabled={pickedIds.length > 0}
          onClick={() => setRemarking(true)}
          title="Write a remark on any question, then approve"
        >
          <MessageSquarePlus size={16} aria-hidden />
          Add remarks
        </Button>
      </div>
        <ReviewActions
          stretch
          showKeys={showKeys}
          busy={false}
          approving={false}
          pickedCount={pickedIds.length}
          approveLabel={approveLabel}
          onSendBack={() => draft.setSending(true)}
          onApprove={() => onApprove(row)}
        />
      <CorrectionDialog items={corrections} assigneeNames={row.assigneeNames} draft={draft} onSend={(payload) => onSendBack(row, payload)} />
      <ApprovalRemarksDialog
        open={remarking}
        title={row.instance.title}
        items={items}
        approveLabel={approveLabel}
        onClose={() => setRemarking(false)}
        onConfirm={(itemRemarks) => { setRemarking(false); onApprove(row, itemRemarks); }}
      />
    </div>
  );
});

const bodyProps = (row: ChecklistRow, draft: ReviewDraft) => ({
  row,
  picked: draft.picked,
  pickedSet: draft.pickedSet,
  photoOnlySet: draft.photoOnlySet,
  looksRightSet: draft.looksRightSet,
  onTogglePicked: draft.togglePicked,
  onPickWith: draft.pickWith,
  onToggleLooksRight: draft.toggleLooksRight,
  onTogglePhotoOnly: draft.togglePhotoOnly,
  onItemNote: draft.setItemNote,
});

interface PaneProps extends FooterProps {
  readOnly?: boolean;
  heading?: 'h1' | 'h2';
  /** Sits beside the title. */
  menu?: ReactNode;
  /** Takes the place of the decision buttons. */
  footer?: ReactNode;
}

/** The review as part of a page: beside the queue on wide screens, or on the run's own page. The decision stays in reach at the bottom. */
export const ReviewPane = ({ row, draft, onApprove, onSendBack, showKeys, readOnly = false, heading: Heading = 'h2', menu, footer }: PaneProps) => (
  <section aria-label={`Review ${row.instance.title}`} className={cn(PANEL_CLASS, 'flex min-h-0 flex-col')}>
    <header className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5 sm:py-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Heading className="line-clamp-2 t-section font-display font-bold text-text">{row.instance.title}</Heading>
        <p className="t-meta text-text-muted">{sentLine(row)}</p>
      </div>
      {menu && <div className="-mr-2 -mt-1 shrink-0">{menu}</div>}
    </header>
    <div className="px-4 pb-4 sm:px-5 sm:pb-5">
      {readOnly ? <ReadOnlyReview key={row.id} row={row} /> : <ReviewPaneBody key={row.id} {...bodyProps(row, draft)} />}
    </div>
    <div className="app-bottom-chrome sticky bottom-0 z-10 flex rounded-b-2xl border-t border-border/60 bg-surface p-3 max-lg:pb-[max(0.75rem,var(--safe-bottom))] sm:p-4">
      {footer ?? <ReviewPaneFooter row={row} draft={draft} showKeys={showKeys} onApprove={onApprove} onSendBack={onSendBack} />}
    </div>
  </section>
);

interface SheetProps extends Omit<FooterProps, 'row'> {
  row: ChecklistRow | null;
  onClose: () => void;
}

/** The review over the queue. It keeps the last run on screen while it slides away. */
export const ReviewSheet = memo(function ReviewSheet({ row, draft, onApprove, onSendBack, showKeys, onClose }: SheetProps) {
  const [shown, setShown] = useState(row);
  if (row && row !== shown) setShown(row);
  const run = row ?? shown;
  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title={run?.instance.title ?? 'Review'}
      description={run ? sentLine(run) : undefined}
      size="2xl"
      bodyClassName="pt-0"
      contentClassName="max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none"
      footer={run ? <ReviewPaneFooter row={run} draft={draft} showKeys={showKeys} onApprove={onApprove} onSendBack={onSendBack} /> : undefined}
    >
      {run && <ReviewPaneBody key={run.id} {...bodyProps(run, draft)} />}
    </Modal>
  );
});
