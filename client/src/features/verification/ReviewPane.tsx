import { memo, useCallback, useMemo, useState } from 'react';
import { Flag, CornerUpLeft, CheckCircle2, Ticket, ChevronDown, ArrowDownToLine } from 'lucide-react';
import { FigureCard, type FigureTone } from '../dashboard/FigureCard';
import { itemFlags } from '../checklist/instance/reviewFlags';
import { GOOD_FROM, FAIR_FROM } from '../../lib/scoreBands';
import { Collapse, IconChip, Modal, NoticeBanner, PANEL_CLASS } from '../../components';
import { cn } from '@/lib/utils';
import { useAuth } from '../../context/AuthContext';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { formatPeriodSpan, formatDateLocal, formatTimeOnly } from '../checklist/checklistDisplay';
import { DetailItemRow } from '../checklist/instance/ChecklistDetailItemRow';
import { PhotoReviewContext } from '../checklist/instance/photoReviewContext';
import { canWaiveRun } from '../checklist/instance/canWaive';
import { answerRightsOf } from '../checklist/instance/answerRights';
import { ReviewEditsProvider } from '../checklist/instance/ReviewEditsProvider';
import { ReviewEditBar } from '../checklist/instance/ReviewEditBar';
import { CompletedGroup } from '../checklist/instance/CompletedGroup';
import { ComplianceMeter } from './ComplianceMeter';
import { PersonContext } from './PersonContext';
import { ReviewActions } from '../checklist/instance/ReviewActions';
import { approveLabelFor } from '../checklist/approvalStage';
import { CorrectionDialog } from './CorrectionDialog';
import { ApprovalRemarksDialog } from './ApprovalRemarksDialog';
import type { ItemRemark } from './decisionRequests';
import { ReviewScoreStrip } from './ReviewScoreStrip';
import { projectReviewScores } from './reviewScore';
import { pickDefaults, runCorrectionItems, type CorrectionItem, type PickDefaults, type SendBackPayload } from './correctionItems';
import type { ReviewDraft } from './useReviewDraft';
import type { ChecklistRow } from './verificationModel';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

export type { SendBackPayload } from './correctionItems';

const rateTone = (rate: number): FigureTone => (rate >= GOOD_FROM ? 'good' : rate >= FAIR_FROM ? 'fair' : 'bad');

const CHECKED_OPEN_MS = 280;

const FIGURE_TONE: Readonly<Record<FigureTone, string>> = { good: 'text-success', fair: 'text-warning', bad: 'text-danger', plain: 'text-text' };

const SummaryFigure = ({ label, value, tone }: { label: string; value: string; tone: string }) => (
  <span className="flex min-w-0 flex-col items-center gap-0.5 px-1 text-center">
    <span className="t-meta font-display font-semibold text-text-muted">{label}</span>
    <span className={cn('t-stat font-display font-bold tabular-nums leading-none', tone)}>{value}</span>
  </span>
);

const useReviewProgress = (row: ChecklistRow, draft: ReviewDraft) => {
  const items = row.instance.items;
  const scores = useMemo(() => projectReviewScores(items, draft.pickedSet), [items, draft.pickedSet]);
  const reviewed = useMemo(
    () => items.filter((i) => draft.pickedSet.has(i.id) || draft.looksRightSet.has(i.id)).length,
    [items, draft.pickedSet, draft.looksRightSet],
  );
  return { scores, reviewed, total: items.length };
};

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
  hideTitle?: boolean;
}

const ReviewPaneBody = memo(function ReviewPaneBody({ row, picked, pickedSet, photoOnlySet, looksRightSet, onTogglePicked, onPickWith, onToggleLooksRight, onTogglePhotoOnly, onItemNote, hideTitle = false }: BodyProps) {
  const { instance, risk } = row;
  const { user } = useAuth();
  const rights = answerRightsOf(user?.role);
  // An admin or PC reviewing someone else's run answers it here, the same as on the run's own
  // page. Everyone else reviews read-only and sends questions back instead.
  const canSetAnswers = rights.liveWhileReviewing && instance.verificationStatus === 'PENDING_APPROVAL';
  const canWaive = canWaiveRun(user, instance);
  const canRaiseTicket = !instance.assigneeIds.includes(user?.id ?? '');
  const items = useMemo(() => [...instance.items].sort((x, y) => x.order - y.order), [instance.items]);
  const correctionById = useMemo(() => new Map<string, CorrectionItem>(runCorrectionItems(items).map((c) => [c.id, c])), [items]);
  const [checkedOpen, setCheckedOpen] = useState(false);
  const isPhone = useMediaQuery('(max-width: 639px)');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const summaryId = `review-summary-${instance.id}`;
  // A question the reviewer has already judged moves out of the way, so what is left on screen
  // is always what still needs them.
  const isDecided = useCallback((item: ChecklistInstanceItem) => looksRightSet.has(item.id) || pickedSet.has(item.id), [looksRightSet, pickedSet]);
  const leftToCheck = useMemo(() => items.filter((i) => !isDecided(i)), [items, isDecided]);
  const checkedItems = useMemo(() => items.filter(isDecided), [items, isDecided]);
  const criticalItems = useMemo(() => items.filter((i) => itemFlags(i).criticalFailed), [items]);
  const period = formatPeriodSpan(instance);
  const submittedDay = instance.submittedAt ? formatDateLocal(instance.submittedAt) : null;
  const photos = risk.photosNeeded > 0 ? `${risk.photosHave}/${risk.photosNeeded}` : risk.photosTaken > 0 ? `${risk.photosTaken} added` : 'None asked';

  const goTo = useCallback((id: string) => {
    const inChecked = checkedItems.some((i) => i.id === id);
    if (inChecked) setCheckedOpen(true);
    const reveal = () => {
      const el = document.getElementById(`item-${id}`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
    };
    if (inChecked) window.setTimeout(reveal, CHECKED_OPEN_MS);
    else requestAnimationFrame(reveal);
  }, [checkedItems]);

  const jumpTo = (id: string | undefined) => (id ? () => goTo(id) : undefined);
  const firstUnanswered = items.find((i) => !i.isDone && !i.isNotApplicable)?.id;
  const firstNoPhoto = items.find((i) => itemFlags(i).missingPhotos)?.id;

  const togglePicked = useCallback((itemId: string) => {
    if (pickedSet.has(itemId)) {
      onTogglePicked(itemId);
      return;
    }
    const correction = correctionById.get(itemId);
    if (correction) onPickWith(itemId, pickDefaults(correction));
    else onTogglePicked(itemId);
  }, [pickedSet, correctionById, onTogglePicked, onPickWith]);

  const renderRow = (item: ChecklistInstanceItem) => (
    <DetailItemRow
      key={item.id}
      item={item}
      instanceId={instance.id}
      canWork={canSetAnswers}
      isLocked={!canSetAnswers}
      currentUserId={user?.id}
      overdue={false}
      selecting
      picked={pickedSet.has(item.id)}
      onTogglePicked={togglePicked}
      looksRight={looksRightSet.has(item.id)}
      onToggleLooksRight={onToggleLooksRight}
      photoOnly={photoOnlySet.has(item.id)}
      onTogglePhotoOnly={onTogglePhotoOnly}
      canWaive={canWaive}
      canRaiseTicket={canRaiseTicket}
      note={picked[item.id] ?? ''}
      onNoteChange={onItemNote}
    />
  );

  return (
    <PhotoReviewContext.Provider value={instance.verificationStatus === 'PENDING_APPROVAL' ? { kind: 'run', ownerId: instance.id } : null}>
      <ReviewEditsProvider instanceId={instance.id} items={items} enabled={canSetAnswers} canUnanswer={rights.unanswer}>
      <div className="flex flex-col gap-3 sm:gap-4">
        <header className="sticky top-0 z-10 -mx-3 -mt-3 flex flex-col gap-1 border-b border-border/60 bg-surface px-3 pb-2 pt-3 sm:-mx-5 sm:-mt-5 sm:gap-2 sm:px-5 sm:pb-3 sm:pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              {!hideTitle && (
                <h2 className="t-section font-display font-bold text-text leading-snug line-clamp-2">{instance.title}</h2>
              )}
              {(row.storeName || instance.submittedByName) && (
                <p className="flex min-w-0 items-center gap-1.5 t-meta font-display font-medium text-text-secondary">
                  {row.storeName && <span className="shrink-0">{row.storeName}</span>}
                  {row.storeName && instance.submittedByName && <span aria-hidden className="text-text-light">·</span>}
                  {instance.submittedByName && <span className="min-w-0 truncate" title={`Filled by ${instance.submittedByName}`}>{instance.submittedByName}</span>}
                </p>
              )}
              {period !== submittedDay && (
                <p className="t-meta font-display text-text-muted">For {period}</p>
              )}
            </div>
            {instance.submittedAt && (
              <time
                dateTime={instance.submittedAt}
                title={`Submitted ${submittedDay}, ${formatTimeOnly(instance.submittedAt)}`}
                className="flex shrink-0 flex-col items-end t-meta font-display font-medium tabular-nums text-text-muted"
              >
                <span>{submittedDay}</span>
                <span className="font-semibold text-text-secondary">{formatTimeOnly(instance.submittedAt)}</span>
              </time>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
            {risk.sentBackTimes > 0 && (
              <IconChip
                icon={CornerUpLeft}
                tone="bg-danger"
                label={risk.sentBackTimes === 1 ? 'Sent back once' : `Sent back ${risk.sentBackTimes} times`}
                title="Total times questions in this run were sent back"
              />
            )}
            {risk.ticketsRaised > 0 && (
              <IconChip icon={Ticket} tone="bg-danger" label={risk.ticketsRaised === 1 ? '1 ticket raised' : `${risk.ticketsRaised} tickets raised`} />
            )}
            {risk.clean && <IconChip icon={CheckCircle2} tone="bg-success" label="No issues" />}
          </div>
        </header>

        {canSetAnswers && (
          <ReviewEditBar locked={false} className="rounded-xl border border-border/60 bg-surface-hover/30 px-3 py-2 max-sm:hidden" />
        )}

        {criticalItems.length > 0 && (
          <NoticeBanner tone="danger" icon={Flag}>
            <div className="flex flex-col gap-2">
              <p className="font-semibold text-text">
                {criticalItems.length === 1 ? '1 critical question failed' : `${criticalItems.length} critical questions failed`}
              </p>
              <ul className="flex flex-col gap-1.5">
                {criticalItems.map((item) => {
                  const isPicked = pickedSet.has(item.id);
                  return (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 leading-snug text-text-secondary max-sm:basis-full sm:line-clamp-2">{item.label}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => goTo(item.id)}
                          aria-label={`Go to: ${item.label}`}
                          title="Go to this question"
                          className="inline-flex min-h-11 min-w-11 md:min-w-0 sm:min-h-8 sm:pointer-coarse:min-h-11 items-center justify-center gap-1 rounded-full border border-border bg-surface px-3 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 ease-out hover:border-border-hover hover:text-text active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40"
                        >
                          <ArrowDownToLine size={16} aria-hidden />
                          <span className="sm:hidden md:inline">Go to</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={isPicked}
                          onClick={() => togglePicked(item.id)}
                          aria-label={isPicked ? `Sending back: ${item.label}` : `Send back: ${item.label}`}
                          title={isPicked ? 'Sending back' : 'Send back'}
                          className={cn(
                            'inline-flex min-h-11 min-w-11 md:min-w-0 sm:min-h-8 sm:pointer-coarse:min-h-11 items-center justify-center gap-1 rounded-full border px-3 t-meta font-display font-semibold outline-none transition-colors duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40',
                            isPicked ? 'border-danger/40 bg-danger/10 text-danger' : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:text-text',
                          )}
                        >
                          <CornerUpLeft size={14} aria-hidden />
                          <span className="sm:hidden md:inline">{isPicked ? 'Sending back' : 'Send back'}</span>
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </NoticeBanner>
        )}

        {/* The numbers that set the review up. On a phone they fold away, so the first question
            is on screen when the pane opens instead of a full screen below it. */}
        <section aria-label="Run summary" className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setSummaryOpen((v) => !v)}
            aria-expanded={summaryOpen}
            aria-controls={summaryId}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-border/60 bg-surface px-1 pr-3 text-left cursor-pointer outline-none transition-colors duration-150 ease-out hover:border-border-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:hidden"
          >
            <span className="grid min-w-0 flex-1 grid-cols-3 divide-x divide-border/60 py-2">
              <SummaryFigure label="Done" value={`${Math.round(risk.completion)}%`} tone={FIGURE_TONE[rateTone(risk.completion)]} />
              <SummaryFigure
                label="Photo Qs"
                value={risk.photosNeeded > 0 ? `${risk.photosHave}/${risk.photosNeeded}` : 'None'}
                tone={risk.photosNeeded === 0 ? 'text-text-muted' : risk.photosHave < risk.photosNeeded ? 'text-danger' : 'text-success'}
              />
              <SummaryFigure
                label="Right"
                value={risk.compliance === null ? '-' : `${Math.round(risk.compliance)}%`}
                tone={risk.compliance === null ? 'text-text-muted' : FIGURE_TONE[rateTone(risk.compliance)]}
              />
            </span>
            <ChevronDown
              size={16}
              aria-hidden
              className={cn('shrink-0 text-text-muted transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]', summaryOpen && 'rotate-180')}
            />
          </button>
          <Collapse id={summaryId} open={summaryOpen || !isPhone} innerClassName="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2">
          <FigureCard
            label="Completion"
            help="Share of the questions that were answered."
            value={risk.completion}
            format={(n) => `${Math.round(n)}%`}
            tone={rateTone(risk.completion)}
            bar={risk.completion}
            loading={false}
            compact
            onClick={jumpTo(firstUnanswered)}
          />
          <FigureCard
            label="Photo questions"
            help={risk.photosNeeded === 0 ? (risk.photosTaken > 0 ? `${risk.photosTaken} photo${risk.photosTaken === 1 ? ' was' : 's were'} added. No question asks for one.` : 'No question in this checklist asks for a photo.') : `${risk.photosHave} of ${risk.photosNeeded} questions that ask for a photo have what they need. A photo asked for on a Yes or No answer counts too.`}
            value={risk.photosNeeded === 0 ? null : risk.photosHave}
            text={photos}
            tone={risk.photosNeeded === 0 ? 'plain' : risk.photosHave < risk.photosNeeded ? 'bad' : 'good'}
            bar={risk.photosNeeded === 0 ? null : (risk.photosHave / risk.photosNeeded) * 100}
            loading={false}
            compact
            onClick={jumpTo(firstNoPhoto)}
          />
        </div>

        <ComplianceMeter risk={risk} className="rounded-lg border border-border/60 bg-surface-hover/30 p-3" />

        <PersonContext items={items} />
          </Collapse>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 flex-1 t-meta font-display text-text-muted leading-relaxed max-sm:hidden">
            {leftToCheck.length === 0 ? (
              'Every question is checked. Approve it, or send the picked ones back.'
            ) : (
              <>
                Mark each question Looks right or Send back.
                <span className="hidden sm:inline"> Picked questions go back for correction together.</span>
              </>
            )}
          </p>
          <span className="shrink-0 rounded-full bg-surface px-2.5 py-0.5 t-meta font-display font-semibold tabular-nums text-text-secondary ring-1 ring-inset ring-border/60 max-sm:ml-auto" role="status">
            {leftToCheck.length} of {items.length} left
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:gap-3">
          {leftToCheck.map((item) => renderRow(item))}
        </div>

        {checkedItems.length > 0 && (
          <CompletedGroup
            id={`review-checked-${instance.id}`}
            count={checkedItems.length}
            total={items.length}
            hint="Questions you have already marked. Open it to change your mind."
            open={checkedOpen}
            onToggle={() => setCheckedOpen((v) => !v)}
            bodyClassName="flex flex-col gap-2 sm:gap-3"
          >
            {checkedItems.map((item) => renderRow(item))}
          </CompletedGroup>
        )}
      </div>
      </ReviewEditsProvider>
    </PhotoReviewContext.Provider>
  );
});

interface FooterProps {
  row: ChecklistRow;
  draft: ReviewDraft;
  onApprove: (row: ChecklistRow, itemRemarks?: ItemRemark[]) => void;
  onSendBack: (row: ChecklistRow, payload: SendBackPayload) => void;
}

const ReviewPaneFooter = memo(function ReviewPaneFooter({ row, draft, onApprove, onSendBack, showScore = false }: FooterProps & { showScore?: boolean }) {
  const count = draft.pickedIds.length;
  const items = useMemo(() => runCorrectionItems(row.instance.items), [row.instance.items]);
  const progress = useReviewProgress(row, draft);
  const { user: reviewer } = useAuth();
  const [approving, setApproving] = useState(false);
  const approveLabel = approveLabelFor(reviewer?.role, row.instance);

  return (
    <div className="flex w-full flex-col gap-2">
      {showScore && <ReviewScoreStrip scores={progress.scores} reviewed={progress.reviewed} total={progress.total} compact />}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 w-full">
        <p className={cn('t-meta font-display text-text-secondary', count === 0 && 'hidden sm:block')}>
          {count > 0 ? (
            <>
              <span className="sm:hidden">{count} picked</span>
              <span className="hidden sm:inline">{`${count} ${count === 1 ? 'question' : 'questions'} picked. Send them for correction, or untick them to approve.`}</span>
            </>
          ) : 'Approve it, or send it for correction. You get 5 seconds to undo either.'}
        </p>
        <ReviewActions
          stretch
          showKeys
          busy={false}
          approving={false}
          pickedCount={count}
          approveLabel={approveLabel}
          onSendBack={() => draft.setSending(true)}
          onApprove={() => setApproving(true)}
        />
      </div>
      <CorrectionDialog items={items} assigneeNames={row.assigneeNames} draft={draft} onSend={(payload) => onSendBack(row, payload)} />
      <ApprovalRemarksDialog
        open={approving}
        title={row.instance.title}
        items={row.instance.items}
        approveLabel={approveLabel}
        onClose={() => setApproving(false)}
        onConfirm={(itemRemarks) => { setApproving(false); onApprove(row, itemRemarks); }}
      />
    </div>
  );
});

const PaneScore = ({ row, draft }: { row: ChecklistRow; draft: ReviewDraft }) => {
  const progress = useReviewProgress(row, draft);
  return <ReviewScoreStrip scores={progress.scores} reviewed={progress.reviewed} total={progress.total} />;
};

interface PaneProps extends FooterProps {
  /** The page scrolls instead of the pane body, so the sticky header pins to the page. */
  pageScroll?: boolean;
}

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

export const ReviewPane = ({ row, draft, onApprove, onSendBack, pageScroll = false }: PaneProps) => (
  <section aria-label={`Review ${row.instance.title}`} className={cn(PANEL_CLASS, 'flex flex-col min-h-0', !pageScroll && 'lg:max-h-[calc(100dvh_-_7rem)]')}>
    <div className="shrink-0 border-b border-border/60 px-3 py-2.5 sm:px-5 sm:py-3">
      <PaneScore row={row} draft={draft} />
    </div>
    <div className={cn('flex-1 min-h-0 p-3 sm:p-5 custom-scrollbar', !pageScroll && 'lg:overflow-y-auto')}>
      <ReviewPaneBody {...bodyProps(row, draft)} />
    </div>
    <div className="shrink-0 flex border-t border-border/60 p-3 sm:p-4">
      <ReviewPaneFooter row={row} draft={draft} onApprove={onApprove} onSendBack={onSendBack} />
    </div>
  </section>
);

interface SheetProps extends FooterProps {
  onClose: () => void;
}

export const ReviewSheet = ({ row, draft, onApprove, onSendBack, onClose }: Omit<SheetProps, 'row'> & { row: ChecklistRow | null }) => (
  <Modal
    open={!!row}
    onClose={onClose}
    title={row?.instance.title ?? 'Review'}
    size="2xl"
    contentClassName="max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none"
    footer={row ? <ReviewPaneFooter row={row} draft={draft} onApprove={onApprove} onSendBack={onSendBack} showScore /> : undefined}
  >
    {row && <ReviewPaneBody key={row.id} {...bodyProps(row, draft)} hideTitle />}
  </Modal>
);
