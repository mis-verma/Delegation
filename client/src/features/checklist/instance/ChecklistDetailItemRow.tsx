import type { ReactNode } from 'react';
import { memo, useContext, type ReactElement } from 'react';
import { AlertTriangle, Camera, Check, Copy, CornerUpLeft, History, ImageOff, MessageSquareText, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ROW_PILL, ROW_PILL_NEUTRAL } from './rowPill';
import { ActionLabel, IconChip, NoticeBanner, ToggleChip } from '../../../components';
import { Switch } from '../../../components/switch';
import { RetakePhotoPanel } from './RetakePhotoPanel';
import { itemFlags, photoBreakdown } from './reviewFlags';
import { PreviousAnswerPanel } from './PreviousAnswerPanel';
import { PhotoThumbs } from '../../verification/PhotoThumbs';
import { itemProblems } from '../../verification/correctionItems';
import { hasItemReason, orderedItemReasons, toggleItemReason } from './sendBackNote';
import { ChecklistInstanceItemCard } from './ChecklistInstanceItemCard';
import { ChecklistInstanceItemAuditCard } from './ChecklistInstanceItemAuditCard';
import { ChecklistInstanceItemNumberEntryCard } from './ChecklistInstanceItemNumberEntryCard';
import { ChecklistInstanceItemRatingCard } from './ChecklistInstanceItemRatingCard';
import { ChecklistInstanceItemBooleanCard } from './ChecklistInstanceItemBooleanCard';
import { ChecklistInstanceItemChoiceCard } from './ChecklistInstanceItemChoiceCard';
import { ChecklistInstanceItemTextCard } from './ChecklistInstanceItemTextCard';
import { ChecklistInstanceItemDateTimeCard } from './ChecklistInstanceItemDateTimeCard';
import { ChecklistInstanceItemGpsCard } from './ChecklistInstanceItemGpsCard';
import { ChecklistInstanceItemSignatureCard } from './ChecklistInstanceItemSignatureCard';
import { ChecklistInstanceItemDualSignatureCard } from './ChecklistInstanceItemDualSignatureCard';
import { ChecklistInstanceItemQrScanCard } from './ChecklistInstanceItemQrScanCard';
import { ChecklistInstanceItemCashTallyCard } from './ChecklistInstanceItemCashTallyCard';
import { ItemRemarksField, RemarkAddControl } from './ItemRemarksField';
import { NotApplicableItemCard } from './NotApplicableItemCard';
import { RaiseTicketAction } from './RaiseTicketAction';
import { WaiveAction } from './WaiveAction';
import { complianceReason, countsAgainstCompliance, waiveNotice } from '../checklistCompliance';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { lostMarks } from '../pointsScore';
import { AuditRunContext, ItemNumberContext } from './itemNumber';
import { isPhotoRating } from '../photoRating';

const QUESTION_NOTE_MAX = 200;

type ItemCardContext = { instanceId: string; canWork: boolean; isLocked: boolean; currentUserId?: string; remarkControl?: ReactNode };

const ITEM_CARD_RENDERERS: Record<ChecklistInstanceItem['itemType'], (item: ChecklistInstanceItem, ctx: ItemCardContext) => ReactElement> = {
  STANDARD: (item, ctx) => (
    <ChecklistInstanceItemCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  AUDIT: (item, ctx) => (
    <ChecklistInstanceItemAuditCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} currentUserId={ctx.currentUserId} isLocked={ctx.isLocked} />
  ),
  NUMBER_ENTRY: (item, ctx) => (
    <ChecklistInstanceItemNumberEntryCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  RATING: (item, ctx) => (
    <ChecklistInstanceItemRatingCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  YES_NO: (item, ctx) => (
    <ChecklistInstanceItemBooleanCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} remarkControl={ctx.remarkControl} />
  ),
  PASS_FAIL: (item, ctx) => (
    <ChecklistInstanceItemBooleanCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} remarkControl={ctx.remarkControl} />
  ),
  MULTIPLE_CHOICE: (item, ctx) => (
    <ChecklistInstanceItemChoiceCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  DROPDOWN: (item, ctx) => (
    <ChecklistInstanceItemChoiceCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  TEXT_BOX: (item, ctx) => (
    <ChecklistInstanceItemTextCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  DATE_TIME: (item, ctx) => (
    <ChecklistInstanceItemDateTimeCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  GPS: (item, ctx) => (
    <ChecklistInstanceItemGpsCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  SIGNATURE: (item, ctx) => (
    <ChecklistInstanceItemSignatureCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  DUAL_SIGNATURE: (item, ctx) => (
    <ChecklistInstanceItemDualSignatureCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  QR_SCAN: (item, ctx) => (
    <ChecklistInstanceItemQrScanCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  CASH_TALLY: (item, ctx) => (
    <ChecklistInstanceItemCashTallyCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
  VIDEO_UPLOAD: (item, ctx) => (
    <ChecklistInstanceItemCard item={item} instanceId={ctx.instanceId} canWork={ctx.canWork} isLocked={ctx.isLocked} />
  ),
};

export interface DetailItemRowProps {
  item: ChecklistInstanceItem;
  instanceId: string;
  canWork: boolean;
  isLocked: boolean;
  currentUserId: string | undefined;
  overdue: boolean;
  selecting?: boolean;
  picked?: boolean;
  onTogglePicked?: (itemId: string) => void;
  canWaive: boolean;
  canRaiseTicket?: boolean;
  note?: string;
  onNoteChange?: (itemId: string, note: string) => void;
  photoOnly?: boolean;
  onTogglePhotoOnly?: (itemId: string) => void;
  looksRight?: boolean;
  onToggleLooksRight?: (itemId: string) => void;
  number?: number;
  /** Locked answers fade while a run is being filled. A review keeps them fully readable. */
  fadeLocked?: boolean;
}

export const DetailItemRow = memo(({
  item, instanceId, canWork, isLocked, currentUserId, overdue, selecting = false, picked = false, onTogglePicked, canWaive, canRaiseTicket = false, note = '', onNoteChange, photoOnly = false, onTogglePhotoOnly, looksRight = false, onToggleLooksRight, number, fadeLocked = true,
}: DetailItemRowProps) => {
  const canEdit = canWork && !isLocked;
  const inlineRemark = (item.itemType === 'YES_NO' || item.itemType === 'PASS_FAIL') && !item.isNotApplicable;
  // An audit shows the mark itself, so it needs no remark and no line on what counts against compliance.
  const audit = useContext(AuditRunContext);
  const reason = audit ? null : complianceReason(item);
  const waived = waiveNotice(item);
  const flags = itemFlags(item);
  const photos = photoBreakdown(item);
  const hasPhotos = item.itemType !== 'AUDIT' && (item.requiredImageCount > 0 || (item.images ?? []).some((i) => i.purpose === 'GENERAL'));
  const retaking = !!item.sendBackPhotoOnly && !item.isDone && canEdit;
  const sentBack = !item.isDone && !!item.sendBackNote;
  const showPhotoRule = item.requiredImageCount > 0 && !item.isNotApplicable && (!canEdit || item.isDone) && !isPhotoRating(item);
  const suggestedReasons = itemProblems(item);
  const showPickedPanel = selecting && picked && !!onNoteChange;
  const showWaive = canWaive && (!!item.waivedAt || (audit ? lostMarks(item) : countsAgainstCompliance(item)));
  const otherActions = selecting || canRaiseTicket || !!item.reviewTicketId;
  // On its own in an audit, Waive sits beside the answers instead of taking a row.
  const waiveInline = audit && inlineRemark && showWaive && !otherActions;
  const showActionRow = otherActions || (showWaive && !waiveInline);
  const inlineControl = audit
    ? waiveInline && <WaiveAction instanceId={instanceId} item={item} />
    : <RemarkAddControl item={item} instanceId={instanceId} required={overdue} canEdit={canEdit} />;
  // While reviewing, the add-remark button joins the action row instead of taking a row of its own.
  const remarkInRow = showActionRow && !inlineRemark && !audit;
  return (
    <ItemNumberContext.Provider value={number}>
      <div id={`item-${item.id}`} data-row-id={item.id} tabIndex={-1} role="group" aria-label={item.label} className={cn('flex flex-col gap-1.5 scroll-mt-4 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background', sentBack && 'relative border border-danger/35 bg-danger/[0.04] p-2 pl-3 sm:p-2.5 sm:pl-3.5 before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-r-full before:bg-danger')}>
        {item.referenceImageUrl && !item.isNotApplicable && (
          <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-surface-hover/30 p-2.5">
            <PhotoThumbs files={[{ id: `reference-${item.id}`, url: item.referenceImageUrl, mimeType: 'image/jpeg', name: 'Example photo' }]} label="Example photo" />
            <p className="t-meta font-display font-medium text-text-secondary">
              <span className="block font-semibold text-text">Example photo</span>
              What a good photo of this looks like.
            </p>
          </div>
        )}
        {showPhotoRule && (
          <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 t-meta font-display font-medium', flags.missingPhotos ? 'text-danger' : 'text-text-muted')}>
            <Camera className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Needs {item.requiredImageCount} {item.requiresLivePhoto ? 'live ' : ''}{item.requiredImageCount === 1 ? 'photo' : 'photos'}.
              {' '}Has {photos.live} live{photos.gallery > 0 ? `, ${photos.gallery} from gallery` : ''}.
            </span>
            {flags.notLive && <IconChip icon={Camera} tone="bg-gold-deep" label="Not live" title="This question needs live camera photos, but some were picked from the gallery" />}
          </p>
        )}
        {(flags.reusedPhoto || flags.oldPhoto) && !item.isNotApplicable && !canEdit && (
          <p className="flex flex-wrap items-center gap-2 t-meta font-display font-medium text-danger">
            <IconChip
              icon={flags.reusedPhoto ? Copy : History}
              tone={flags.reusedPhoto ? 'bg-alert' : 'bg-gold-deep'}
              label={flags.reusedPhoto ? 'Photo reused' : 'Old photo'}
              title={flags.reusedPhoto ? 'This photo looks the same as one uploaded earlier for another question' : 'This photo was taken before this checklist opened'}
            />
            <span className="text-text-secondary">{flags.reusedPhoto ? 'Looks the same as a photo from an earlier question. Check it is for this one.' : 'Taken before this checklist opened. Check it shows today.'}</span>
          </p>
        )}
        {flags.weakPhoto && !canEdit && (
          <p className="flex flex-wrap items-center gap-2 t-meta font-display font-medium">
            <IconChip icon={ImageOff} tone="bg-gold-deep" label="Weak photo" title="A photo looks blurry, too dark or too bright" />
            <span className="text-text-secondary">A photo may be hard to read. Open it and check, or send this question back for a clearer one.</span>
          </p>
        )}
        {item.reviewRemark && (
          <p className="flex items-start gap-2 rounded-xl border border-primary-500/25 bg-primary-500/[0.06] px-3 py-2 t-meta font-display text-text">
            <MessageSquareText size={14} className="mt-px shrink-0 text-primary-600 dark:text-primary-300" aria-hidden />
            <span><span className="font-semibold text-text-muted">Reviewer: </span>{item.reviewRemark}</span>
          </p>
        )}
        {reason && !canEdit && (
          <NoticeBanner tone="warning" icon={AlertTriangle} className="items-center p-2.5 px-3.5 font-medium">
            {reason}
          </NoticeBanner>
        )}
        {waived && (
          <NoticeBanner tone="info" icon={ShieldCheck} className="items-center p-2.5 px-3.5 font-medium">
            {waived}
          </NoticeBanner>
        )}
        {sentBack && (
          <div className="flex items-start gap-2.5 rounded-xl bg-danger/10 px-3 py-2.5" role="note">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-danger text-white" aria-hidden="true">
              {item.sendBackPhotoOnly ? <Camera size={14} strokeWidth={2.25} /> : <CornerUpLeft size={14} strokeWidth={2.25} />}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="t-meta font-display font-bold text-danger">
                {item.sendBackPhotoOnly ? 'Sent back · Add a new photo, the answer stays' : 'Sent back · Fix this answer'}
              </p>
              <p className="t-card leading-snug text-text break-words">{item.sendBackNote}</p>
            </div>
          </div>
        )}
        <div className={cn('overflow-hidden rounded-2xl border bg-surface [&>*:first-child]:rounded-none [&>*:first-child]:border-0 max-sm:[&>*:first-child]:gap-2.5 max-sm:[&>*:first-child]:p-3', !fadeLocked && '[&>*:first-child]:opacity-100', sentBack ? 'border-danger/30' : 'border-border/60')}>
          {item.isNotApplicable ? (
            <NotApplicableItemCard item={item} instanceId={instanceId} canEdit={canEdit} />
          ) : (
            ITEM_CARD_RENDERERS[item.itemType](item, { instanceId, canWork: retaking ? false : canWork, isLocked, currentUserId, remarkControl: inlineRemark ? inlineControl : null })
          )}
          {retaking && <RetakePhotoPanel item={item} instanceId={instanceId} />}
          {selecting && !!item.definitionItemId && (
            <div className="border-t border-border/50 px-3 py-0.5 sm:px-4 sm:py-1">
              <PreviousAnswerPanel instanceId={instanceId} itemId={item.id} />
            </div>
          )}
          <div className={cn('px-3 sm:px-4 empty:hidden', audit ? 'pb-3' : 'border-t border-border/50 py-1.5 sm:py-2')}>
            <ItemRemarksField item={item} instanceId={instanceId} required={overdue && !audit} canEdit={canEdit} addInline={audit || inlineRemark || remarkInRow} />
          </div>
          {showActionRow && (
            <div className="flex items-center justify-between gap-2 border-t border-border/50 px-3 py-1.5 sm:px-4">
              {selecting && onToggleLooksRight ? (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Your check of: ${item.label}`}>
                  <button
                    type="button"
                    aria-pressed={looksRight}
                    onClick={() => onToggleLooksRight(item.id)}
                    aria-label={`Looks right: ${item.label}`}
                    title="Looks right"
                    className={cn(ROW_PILL, looksRight ? 'border-success/40 bg-success/10 text-success' : ROW_PILL_NEUTRAL)}
                  >
                    <Check size={14} strokeWidth={2.75} aria-hidden />
                    <ActionLabel>Looks right</ActionLabel>
                  </button>
                  <button
                    type="button"
                    aria-pressed={picked}
                    onClick={() => onTogglePicked?.(item.id)}
                    aria-label={picked ? `Sending back: ${item.label}` : `Send back: ${item.label}`}
                    title={picked ? 'Sending back' : 'Send back'}
                    className={cn(ROW_PILL, picked ? 'border-danger/40 bg-danger/10 text-danger' : ROW_PILL_NEUTRAL)}
                  >
                    <CornerUpLeft size={14} strokeWidth={2.5} aria-hidden />
                    <ActionLabel>{picked ? 'Sending back' : 'Send back'}</ActionLabel>
                  </button>
                </div>
              ) : selecting ? (
                <button
                  type="button"
                  aria-pressed={picked}
                  onClick={() => onTogglePicked?.(item.id)}
                  aria-label={picked ? `Sending back: ${item.label}` : `Send back: ${item.label}`}
                  title={picked ? 'Sending back' : 'Send back'}
                  className={cn(ROW_PILL, picked ? 'border-danger/40 bg-danger/10 text-danger' : ROW_PILL_NEUTRAL)}
                >
                  <CornerUpLeft size={14} strokeWidth={2.5} aria-hidden />
                  <ActionLabel>{picked ? 'Sending back' : 'Send back'}</ActionLabel>
                </button>
              ) : <span />}
              <div className="flex items-center gap-2">
                {remarkInRow && <RemarkAddControl item={item} instanceId={instanceId} required={overdue} canEdit={canEdit} className="rounded-full border-border bg-transparent" />}
                {showWaive && <WaiveAction instanceId={instanceId} item={item} />}
                {(canRaiseTicket || item.reviewTicketId) && <RaiseTicketAction item={item} canRaise={canRaiseTicket} />}
              </div>
            </div>
          )}
          {selecting && onNoteChange && (
            <div
              className={cn(
                'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
                showPickedPanel ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
              )}
              inert={!showPickedPanel}
              aria-hidden={!showPickedPanel}
            >
            <div className="min-h-0 overflow-hidden">
            <div className="flex flex-col gap-2 border-t border-border/50 px-3 py-2.5 sm:px-4">
              {hasPhotos && onTogglePhotoOnly && (
                <label htmlFor={`photo-only-${item.id}`} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 sm:min-h-9 sm:pointer-coarse:min-h-11">
                  <span className="flex min-w-0 flex-col">
                    <span className="t-card font-display font-semibold text-text">New photo only</span>
                    <span className="t-meta text-text-muted">The answer stays. The team only retakes the photo.</span>
                  </span>
                  <Switch id={`photo-only-${item.id}`} checked={photoOnly} onChange={() => onTogglePhotoOnly(item.id)} />
                </label>
              )}
              <div className="flex flex-wrap gap-2" role="group" aria-label={`Reasons for: ${item.label}`}>
                {orderedItemReasons(suggestedReasons).map((option) => (
                  <ToggleChip key={option} on={hasItemReason(note, option)} onClick={() => onNoteChange(item.id, toggleItemReason(note, option, QUESTION_NOTE_MAX))}>
                    {option}
                  </ToggleChip>
                ))}
              </div>
              <input
                type="text"
                value={note}
                maxLength={QUESTION_NOTE_MAX}
                onChange={(e) => onNoteChange(item.id, e.target.value)}
                placeholder="Note for this question (optional)"
                aria-label={`Note for: ${item.label}`}
                className="field-box"
              />
            </div>
            </div>
            </div>
          )}
        </div>
      </div>
    </ItemNumberContext.Provider>
  );
});
DetailItemRow.displayName = 'DetailItemRow';
