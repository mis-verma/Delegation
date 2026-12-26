import { memo, useCallback, useContext, useId, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { haptic } from '../../../lib/haptics';
import { AlertTriangle, Camera, Check, CircleSlash, ImageUp, MessageSquareText, Pencil, RotateCcw, TicketPlus, BellRing, X, type LucideIcon } from 'lucide-react';
import {
  useSetChecklistInstanceItemDoneMutation,
  useUploadChecklistInstanceImagesMutation,
  useDeleteChecklistInstanceImageMutation,
} from '../hook';
import { Button, IconChip, Textarea } from '../../../components';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { cn } from '@/lib/utils';
import { ChecklistItemCardHeader } from './ChecklistItemCardHeader';
import { ItemCardShell } from './ItemCardShell';
import { ANSWER_BASE } from './answerButton';
import { ItemError } from './ItemError';
import { EvidenceThumb } from './EvidenceThumb';
import { FailedPhotoNote } from './FailedPhotoNote';
import { isFailedPhoto, passingPhotos } from '../photoQuality';
import { CaptureButton, UploadingHint } from './CaptureButton';
import { StagedPhotoTile } from './StagedPhotoTile';
import { actionsForAnswer, type YesNoAnswer as Answer } from './answerRules';
import { AnswerGuide, type AnswerGuideLine } from './AnswerGuide';
import { PhotoStatusIcon } from './PhotoStatusIcon';
import { AuditRunContext } from './itemNumber';
import { useStagedPhotos } from './stagedPhotos';
import { MAX_LIVE_PHOTOS } from './cameraSupport';
import { isFlaggedAnswer } from '../checklistDisplay';
import { RemarkDialog } from './ItemRemarksField';
import { useMarkNotApplicable } from './useMarkNotApplicable';
import { isEarlierPhoto, photosInRound, useRoundStart } from './correctionRound';
import { describeAnswer, useReviewEdits } from './reviewEdits';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import type { ChecklistConditionalAction } from '../../../api/checklistDefinitions';
import type { CaptureMethod } from '../../../api/ticket';

interface ChecklistInstanceItemBooleanCardProps {
  item:          ChecklistInstanceItem;
  instanceId:    string;
  canWork:       boolean;
  isLocked:      boolean;
  remarkControl?: ReactNode;
}

const LABELS_BY_ITEM_TYPE: Partial<Record<ChecklistInstanceItem['itemType'], { yes: string; no: string }>> = {
  YES_NO: { yes: 'Yes', no: 'No' },
  PASS_FAIL: { yes: 'Pass', no: 'Fail' },
};

const FOLLOW_UP: Record<ChecklistConditionalAction, { label: string; icon: LucideIcon }> = {
  REQUIRE_PHOTO: { label: 'Add a photo', icon: Camera },
  ASK_REASON: { label: "Explain what's wrong", icon: MessageSquareText },
  CREATE_ISSUE: { label: 'A ticket is raised', icon: TicketPlus },
  NOTIFY_AREA_MANAGER: { label: 'Area manager is told', icon: BellRing },
};

type Tone = 'good' | 'bad' | 'plain' | 'muted';

const TONE_LOOK: Record<Tone, { saved: string; picked: string; idle: string }> = {
  good: {
    saved: 'border-success bg-success text-white font-bold',
    picked: 'border-success bg-success text-white ring-2 ring-success/25',
    idle: 'border-border/70 bg-surface text-text hover:border-border-hover hover:bg-surface-hover',
  },
  bad: {
    saved: 'border-danger bg-danger text-white font-bold',
    picked: 'border-danger bg-danger text-white ring-2 ring-danger/25',
    idle: 'border-border/70 bg-surface text-text hover:border-border-hover hover:bg-surface-hover',
  },
  plain: {
    saved: 'border-primary-500/45 bg-primary-500/10 text-primary-700 font-bold dark:text-primary-300',
    picked: 'border-primary-500/60 bg-surface text-primary-700 ring-2 ring-primary-500/20 dark:text-primary-300',
    idle: 'border-border/70 bg-surface text-text hover:border-primary-500/40 hover:bg-primary-500/[0.05]',
  },
  muted: { saved: '', picked: '', idle: 'border-border/60 bg-surface-hover/40 text-text-secondary hover:border-border-hover hover:bg-surface-hover hover:text-text' },
};

const toneFor = (accepted: readonly string[], value: Answer): Tone =>
  accepted.length ? (accepted.includes(value) ? 'good' : 'bad') : 'plain';

export const ChecklistInstanceItemBooleanCard = memo(function ChecklistInstanceItemBooleanCard({ item, instanceId, canWork, isLocked, remarkControl }: ChecklistInstanceItemBooleanCardProps) {
  const reasonId = useId();
  const setItemDone = useSetChecklistInstanceItemDoneMutation(instanceId);
  const edits = useReviewEdits();
  const uploadImages = useUploadChecklistInstanceImagesMutation(instanceId);
  const deleteImage = useDeleteChecklistInstanceImageMutation(instanceId);
  const staging = useStagedPhotos();
  const labels = LABELS_BY_ITEM_TYPE[item.itemType] ?? LABELS_BY_ITEM_TYPE.YES_NO!;
  const interactive = canWork && !isLocked;
  const audit = useContext(AuditRunContext);
  // Yes and No save on the tap. The photo is added on the card at any time before submitting, so it never holds up the answer.
  // A reviewer correcting an answer isn't at the store, so they get no camera here.
  const photoLater = !edits.reviewing;

  // An audit asks for no reason: a wrong answer simply loses its marks.
  const followUps = (value: Answer) => actionsForAnswer(item, value).filter((action) => !audit || action !== 'ASK_REASON');
  const yesActions = followUps('YES');
  const noActions = followUps('NO');
  const actionsFor = (value: Answer) => (value === 'YES' ? yesActions : noActions);
  const opensSheet = (value: Answer) => actionsFor(value).includes('ASK_REASON');

  const [pendingAnswer, setPendingAnswer] = useState<Answer | null>(null);
  const [justPicked, setJustPicked] = useState<Answer | null>(null);
  const [editingSaved, setEditingSaved] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const sheetAnswer = useRef<Answer | null>(null);
  const baselinePhotos = useRef<ReadonlySet<string>>(new Set());
  const [reasonDraft, setReasonDraft] = useState(item.conditionalReasonValue ?? '');
  const [naOpen, setNaOpen] = useState(false);
  const na = useMarkNotApplicable(item, instanceId);
  const [noOpen, setNoOpen] = useState(false);
  const accepted = item.acceptableAnswers ?? [];

  const savedAnswerNow = item.isDone && !item.isNotApplicable ? item.booleanAnswer : null;
  if (justPicked && (savedAnswerNow === justPicked || item.isNotApplicable)) setJustPicked(null);
  const shownAnswer = pendingAnswer ?? justPicked ?? savedAnswerNow;
  const activeActions = shownAnswer ? actionsFor(shownAnswer) : [];
  const needsPhoto = activeActions.includes('REQUIRE_PHOTO');
  const needsReason = activeActions.includes('ASK_REASON');
  const photoOnSomeAnswer = yesActions.includes('REQUIRE_PHOTO') || noActions.includes('REQUIRE_PHOTO');
  const conditionalPurpose = shownAnswer ? (`CONDITIONAL_${shownAnswer}` as const) : null;
  const images = (item.images ?? []).filter((img) => img.purpose === conditionalPurpose);
  const sessionPhotos = images.filter((img) => !baselinePhotos.current.has(img.id));
  const sessionIds = new Set(sessionPhotos.map((img) => img.id));
  const reasonReady = !needsReason || reasonDraft.trim().length > 0;
  const roundStart = useRoundStart(item);
  const passingInRound = passingPhotos(photosInRound(images, roundStart)).length;
  const hasPhotoInRound = passingInRound > 0;
  const photoRoom = Math.max(0, Math.min(item.maxImageCount ?? MAX_LIVE_PHOTOS, MAX_LIVE_PHOTOS) - passingInRound);
  const photoReady = !needsPhoto || passingPhotos(images).length > 0;
  const canAddHere = interactive && !photoLater && pendingAnswer === null && photoRoom > 0;
  const capturesHere = interactive && (photoLater ? pendingAnswer === null : pendingAnswer !== null);
  // In an audit the photo buttons under the answer already say it is needed.
  const showPhotoIcon = needsPhoto ? !(audit && capturesHere) : interactive && !shownAnswer && photoOnSomeAnswer;
  const showPhotos = needsPhoto && !(photoLater && pendingAnswer !== null);
  const readyToSave = pendingAnswer !== null && reasonReady;

  const discardSession = () => {
    for (const img of sessionPhotos) if (!isFailedPhoto(img)) deleteImage.mutate(img.id);
    baselinePhotos.current = new Set(images.filter((img) => !sessionPhotos.includes(img) || isFailedPhoto(img)).map((img) => img.id));
  };

  const { mutate: mutateDone, isPending: saving } = setItemDone;
  const { isPending: uploading } = uploadImages;
  const itemId = item.id;
  const openEditor = (answer: Answer) => {
    sheetAnswer.current = answer;
    setPendingAnswer(answer);
  };
  const closeEditor = useCallback(() => {
    sheetAnswer.current = null;
    setEditingSaved(false);
    setPendingAnswer(null);
  }, []);
  const { record } = edits;
  const save = useCallback((answer: Answer, reason: string | undefined) => {
    record(item);
    setJustPicked(answer);
    // Typed words stay on screen until they are safely saved; a photo is already saved, so its sheet can go now.
    if (!reason) closeEditor();
    mutateDone(
      { itemId, isDone: true, booleanAnswer: answer, conditionalReasonValue: reason },
      { onSuccess: () => { if (reason) closeEditor(); }, onError: () => setJustPicked(null) },
    );
  }, [record, item, mutateDone, itemId, closeEditor]);

  const savedDone = item.isDone;
  const savedAnswer = item.booleanAnswer;
  const savedReasonText = (item.conditionalReasonValue ?? '').trim();
  const commit = useCallback((answer: Answer, reason: string | undefined) => {
    if (savedDone && savedAnswer === answer && (reason ?? '') === savedReasonText) {
      closeEditor();
      return;
    }
    save(answer, reason);
  }, [savedDone, savedAnswer, savedReasonText, save, closeEditor]);

  const editSaved = () => {
    if (!interactive || !item.isDone || !item.booleanAnswer) return;
    haptic('tap');
    baselinePhotos.current = new Set(images.map((img) => img.id));
    setReasonDraft(item.conditionalReasonValue ?? '');
    setEditingSaved(true);
    openEditor(item.booleanAnswer);
  };

  const pickAnswer = (value: Answer) => {
    if (!interactive || setItemDone.isPending) return;
    haptic('tap');
    if (pendingAnswer === value) {
      discardSession();
      closeEditor();
      setReasonDraft(item.conditionalReasonValue ?? '');
      return;
    }
    if (!pendingAnswer && item.isDone && item.booleanAnswer === value) return;
    if (value === 'NO' && noActions.length === 0 && !edits.reviewing && !audit) {
      if (pendingAnswer !== null) {
        discardSession();
        closeEditor();
      }
      setNoOpen(true);
      return;
    }
    if (opensSheet(value)) {
      if (pendingAnswer === null) baselinePhotos.current = new Set(images.map((img) => img.id));
      else discardSession();
      setReasonDraft(item.booleanAnswer === value ? item.conditionalReasonValue ?? '' : '');
      setEditingSaved(false);
      openEditor(value);
      return;
    }
    if (pendingAnswer !== null) {
      discardSession();
      closeEditor();
    }
    setReasonDraft('');
    save(value, undefined);
  };

  const handleFiles = (files: FileList | null, captureMethod: CaptureMethod) => {
    if (!files || !files.length || !conditionalPurpose) return;
    const picked = Array.from(files);
    const fits = picked.slice(0, photoRoom);
    if (fits.length < picked.length) {
      toast.warning(photoRoom > 0
        ? `Only ${photoRoom} more ${photoRoom === 1 ? 'photo fits' : 'photos fit'} on this question. The rest were left out.`
        : 'This question already has the most photos it allows.');
    }
    if (fits.length === 0) return;
    const sheetFor = pendingAnswer;
    staging.stage(fits);
    uploadImages.mutate(
      { itemId: item.id, files: fits, captureMethod, purpose: conditionalPurpose, pickBatch: staging.takeBatch },
      {
        onSuccess: (saved) => {
          if (!sheetFor) return;
          const clear = passingPhotos(saved);
          if (sheetAnswer.current !== sheetFor) {
            // They cancelled while it was uploading, so the photo goes too.
            for (const img of clear) deleteImage.mutate(img.id);
            return;
          }
          if (!needsReason && clear.length > 0) commit(sheetFor, undefined);
        },
        onSettled: staging.clear,
      },
    );
  };

  const savedReason = pendingAnswer === null && item.isDone ? item.conditionalReasonValue : null;
  const showFollowUp = pendingAnswer !== null || (item.isDone && (needsReason || needsPhoto)) || !!savedReason;
  const previousAnswer = !item.isDone && !pendingAnswer && item.booleanAnswer ? (item.booleanAnswer === 'YES' ? labels.yes : labels.no) : null;
  const flagged = !audit && item.isDone && isFlaggedAnswer(item);
  const resetTo = edits.original(item);
  const canFollowUp = yesActions.length > 0 || noActions.length > 0 || !!item.conditionalReasonValue;
  // An audit keeps all three answers in reach, so changing one never needs the answer cleared first.
  const canMarkNa = interactive && (audit || !item.isDone) && pendingAnswer === null && !setItemDone.isPending && item.allowNotApplicable !== false;

  const pendingTone = pendingAnswer ? toneFor(accepted, pendingAnswer) : 'plain';
  const pendingLabel = pendingAnswer === 'NO' ? labels.no : labels.yes;
  const sheetTitle = needsReason
    ? (pendingAnswer === 'NO' ? (item.itemType === 'PASS_FAIL' ? "What made it fail?" : "What's not right?") : `Why is it ${pendingLabel}?`)
    : needsPhoto ? `Add a photo for ${pendingLabel}` : `Answer ${pendingLabel}`;

  const cancelPending = () => {
    discardSession();
    closeEditor();
    setReasonDraft(item.conditionalReasonValue ?? '');
  };

  const isMet = (action: ChecklistConditionalAction) => (action === 'ASK_REASON' ? reasonReady : action === 'REQUIRE_PHOTO' ? photoReady : true);
  // The sheet's title already names a single need, and on the card a reason or photo that is there speaks for itself.
  const shownNeeds = pendingAnswer
    ? activeActions.length > 1 && !photoLater ? activeActions : []
    : activeActions.filter((action) => (!isMet(action) && !(capturesHere && action === 'REQUIRE_PHOTO')) || (action !== 'ASK_REASON' && action !== 'REQUIRE_PHOTO'));

  const followUpBody = (
    <div className="flex flex-col gap-3">
      {pendingAnswer && item.sendBackNote && (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 t-meta font-display text-text">
          <span className="font-semibold text-danger">Reviewer said: </span>{item.sendBackNote}
        </p>
      )}
      {(shownNeeds.length > 0 || saving) && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Needed for this answer">
          {shownNeeds.map((action) => {
            const { label, icon } = FOLLOW_UP[action];
            const done = isMet(action);
            return (
              <li key={action}>
                <IconChip icon={done ? Check : icon} tone={done ? 'bg-success-strong' : 'bg-gold-deep'} label={label} />
              </li>
            );
          })}
          {saving && <li><IconChip icon={false} label="Saving" /></li>}
        </ul>
      )}

      {(needsReason || !!savedReason) && (
        pendingAnswer ? (
          <Textarea
            ref={reasonRef}
            id={reasonId}
            label="Reason"
            labelClassName="font-display font-medium"
            autoFocus
            value={reasonDraft}
            onChange={(e) => setReasonDraft(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Describe what's wrong, so the reviewer understands why."
            className="min-h-0 px-3 py-2 rounded-lg resize-none"
          />
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 flex-1 t-meta font-display italic text-text"><span className="not-italic font-semibold text-text-muted">Reason: </span>"{item.conditionalReasonValue}"</p>
            {interactive && needsReason && !!savedReason && (
              <Button variant="ghost" size="sm" onClick={editSaved} className="h-9 shrink-0 px-2.5" aria-label={`Edit reason: ${item.label}`}>
                <Pencil size={14} aria-hidden />
                Edit
              </Button>
            )}
          </div>
        )
      )}

      {showPhotos && (
        <div className="flex flex-col gap-2">
          {(images.length > 0 || staging.list.length > 0 || canAddHere) && (
            <div className="flex flex-wrap gap-2">
              {staging.list.map((photo) => (
                <StagedPhotoTile key={photo.url} photo={photo} onRemove={staging.remove} />
              ))}
              {images.map((img) => (
                <EvidenceThumb
                  key={img.id}
                  image={img}
                  siblings={images}
                  large
                  earlier={isEarlierPhoto(img, roundStart)}
                  onDelete={interactive && (!editingSaved || sessionIds.has(img.id)) ? deleteImage.mutate : undefined}
                  deleting={deleteImage.isPending && deleteImage.variables === img.id}
                />
              ))}
              {canAddHere && (
                <button
                  type="button"
                  onClick={editSaved}
                  aria-label={`Add ${images.length > 0 ? 'another' : 'a'} photo: ${item.label}`}
                  className="flex size-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-hover bg-surface t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 ease-out hover:border-primary-500/50 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.97] sm:size-28 [-webkit-tap-highlight-color:transparent]"
                >
                  <Camera size={18} aria-hidden />
                  Add photo
                </button>
              )}
            </div>
          )}
          <FailedPhotoNote count={images.length - passingPhotos(images).length} needsMore={passingPhotos(images).length === 0} />
          {capturesHere && (
            <div className="flex flex-col gap-2">
              <div className={cn('grid gap-2', item.requiresLivePhoto ? 'grid-cols-1' : 'grid-cols-2')}>
                <CaptureButton icon={Camera} label={hasPhotoInRound ? 'Add photo' : 'Take photo'} ariaLabel={`${hasPhotoInRound ? 'Add another photo' : 'Take photo'}: ${item.label}`} live surface={hasPhotoInRound} block burst limit={photoRoom} accept="image/*" disabled={uploading || photoRoom <= 0} onFiles={handleFiles} />
                {!item.requiresLivePhoto && (
                  <CaptureButton icon={ImageUp} label="Gallery" ariaLabel={`Gallery photo: ${item.label}`} live={false} surface block accept="image/*" disabled={uploading || photoRoom <= 0} onFiles={handleFiles} />
                )}
              </div>
              {uploadImages.isPending && <UploadingHint progress={uploadImages.progress} />}
            </div>
          )}
        </div>
      )}

    </div>
  );

  const guideLines: AnswerGuideLine[] = ([
    ['YES', labels.yes, yesActions],
    ['NO', labels.no, noActions],
  ] as const)
    .filter(([, , actions]) => actions.length > 0)
    .map(([key, label, actions]) => ({ key, answer: label, need: actions.map((a) => FOLLOW_UP[a].label.toLowerCase()).join(', ') }));

  const answerButton = (value: Answer) => {
    const label = value === 'YES' ? labels.yes : labels.no;
    const on = shownAnswer === value;
    const look = TONE_LOOK[toneFor(accepted, value)];
    const filled = on && item.isDone && !pendingAnswer;
    return (
      <button
        key={value}
        type="button"
        disabled={!interactive}
        onClick={() => pickAnswer(value)}
        aria-pressed={on}
        className={cn(
          ANSWER_BASE,
          audit && accepted.length > 0 && 'flex-col gap-0 py-1 leading-tight sm:flex-row sm:gap-2',
          filled ? look.saved : on ? look.picked : look.idle,
          interactive ? 'cursor-pointer' : cn('cursor-not-allowed', !on && 'opacity-50'),
        )}
      >
        <span className="truncate">{label}</span>
        {audit && accepted.length > 0 && (
          <span className={cn('t-meta font-semibold tabular-nums', !on && 'text-text-muted')}>{accepted.includes(value) ? '100%' : '0%'}</span>
        )}
      </button>
    );
  };

  return (
    <ItemCardShell isLocked={isLocked}>
      <ChecklistItemCardHeader
        item={item}
        interactive={interactive}
        reopenPending={setItemDone.isPending}
        onReopen={audit && !edits.reviewing ? undefined : () => { closeEditor(); setReasonDraft(''); setItemDone.mutate({ itemId: item.id, isDone: false, booleanAnswer: item.booleanAnswer ?? undefined }); }}
      />

      <ItemError error={setItemDone.error} fallback="Couldn't save that answer." />

      {previousAnswer && interactive && (
        <p className="t-meta text-text-muted">You answered {previousAnswer} last time. Please take another look and answer again.</p>
      )}

      <div className={cn('flex items-center gap-2', !audit && 'max-sm:pl-9')}>
        <div className={cn('grid min-w-0 flex-1 gap-1.5 sm:max-w-lg sm:gap-2', canMarkNa ? 'grid-cols-[1fr_1fr_auto] sm:grid-cols-3' : 'grid-cols-2')} role="group" aria-label={`Answer: ${item.label}`}>
          {answerButton('YES')}
          {answerButton('NO')}
          {canMarkNa && (
            <button
              type="button"
              onClick={() => { haptic('tap'); if (na.needsReason) setNaOpen(true); else na.markNow(); }}
              aria-label={`Mark not applicable: ${item.label}`}
              title="Not applicable"
              className="group flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border/60 bg-surface-hover/50 px-3 font-display text-sm font-semibold text-text-secondary outline-none transition-colors duration-150 ease-out hover:border-border-hover hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.97] sm:t-card pointer-coarse:min-h-11 [-webkit-tap-highlight-color:transparent]"
            >
              <CircleSlash size={14} aria-hidden className="shrink-0 text-text-light transition-colors duration-150 group-hover:text-text" />
              N/A
            </button>
          )}
        </div>
        {showPhotoIcon && <PhotoStatusIcon count={passingPhotos(images).length} />}
        {remarkControl}
        {interactive && guideLines.length > 0 && <AnswerGuide label={item.label} lines={guideLines} />}
      </div>
      {resetTo && interactive && (
        <div className="view-enter flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="t-meta font-display text-text-muted">
            You changed this. It came in as {describeAnswer(resetTo, item.itemType)}.
          </p>
          <Button variant="ghost" size="sm" disabled={edits.saving} onClick={() => edits.reset(item)} aria-label={`Put back the original answer: ${item.label}`}>
            <RotateCcw size={14} aria-hidden />
            Put it back
          </Button>
        </div>
      )}

      {naOpen && (
        <RemarkDialog
          item={item}
          instanceId={instanceId}
          mode="na"
          saved=""
          missing={false}
          onClose={() => setNaOpen(false)}
        />
      )}

      {noOpen && (
        <RemarkDialog
          item={item}
          instanceId={instanceId}
          mode="no"
          saved=""
          missing={false}
          onClose={() => setNoOpen(false)}
        />
      )}

      {canFollowUp && pendingAnswer === null && showFollowUp && (
        <div className={cn('view-enter flex flex-col gap-3 rounded-xl border border-border/60 bg-surface-hover/40 p-3', audit && 'max-sm:border-0 max-sm:bg-transparent max-sm:p-0')}>
          {followUpBody}
        </div>
      )}

      <Dialog open={pendingAnswer !== null} onOpenChange={(next) => { if (!next && !saving) cancelPending(); }}>
        <DialogContent className="flex max-h-[90dvh] flex-col gap-4 sm:max-w-md" onOpenAutoFocus={(e) => { if (!needsReason) e.preventDefault(); }}>
          <DialogHeader className="items-start text-left">
            <span className={cn('flex size-11 items-center justify-center rounded-2xl text-white', pendingTone === 'bad' ? 'bg-danger' : pendingTone === 'good' ? 'bg-success-strong' : 'bg-primary-600')} aria-hidden="true">
              {pendingAnswer === 'NO' ? <X size={20} strokeWidth={3} /> : <Check size={20} strokeWidth={3} />}
            </span>
            <DialogTitle className="text-lg">{sheetTitle}</DialogTitle>
            <DialogDescription className="t-card font-medium text-text-secondary">{item.label}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pt-2">{followUpBody}</div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={cancelPending} className="pointer-coarse:h-12">Cancel</Button>
            <Button
              type="button"
              variant="primary"
              disabled={!readyToSave || uploading}
              isLoading={saving}
              onClick={() => { if (pendingAnswer) commit(pendingAnswer, needsReason ? reasonDraft.trim() : undefined); }}
              className="pointer-coarse:h-12"
            >
              {!saving && <Check size={16} strokeWidth={2.75} aria-hidden="true" />}
              Save {pendingAnswer === 'NO' ? labels.no : labels.yes}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {item.issueId && shownAnswer && !activeActions.includes('CREATE_ISSUE') && (
        <p className="flex items-start gap-1.5 t-meta font-display text-text-muted">
          <TicketPlus className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          A ticket was raised for an earlier answer. It stays open until someone closes it.
        </p>
      )}

      {flagged && !interactive && (
        <IconChip icon={AlertTriangle} tone="bg-alert" label="Flagged: counts against compliance, even with a reason or photo" className="h-auto min-h-7 w-fit max-w-full py-1" labelClassName="whitespace-normal" />
      )}
    </ItemCardShell>
  );
});
