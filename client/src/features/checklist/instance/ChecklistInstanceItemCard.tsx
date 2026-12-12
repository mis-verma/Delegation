import { memo, useEffect, useRef, useState } from 'react';
import { haptic } from '../../../lib/haptics';
import { Check, Camera, ImageUp, Video } from 'lucide-react';
import {
  useSetChecklistInstanceItemDoneMutation,
  useUploadChecklistInstanceImagesMutation,
  useDeleteChecklistInstanceImageMutation,
} from '../hook';
import { IconChip, PANEL_CLASS } from '../../../components';
import { cn } from '@/lib/utils';
import { useCanReopen } from './useCanReopen';
import { ChecklistItemCardHeader } from './ChecklistItemCardHeader';
import { itemRequirementBadges } from './checklistItemIcon';
import { ItemCardShell } from './ItemCardShell';
import { ItemSourceTag } from './ItemSourceTag';
import { ItemError } from './ItemError';
import { ItemActionButton } from './ItemActionButton';
import { EvidenceThumb } from './EvidenceThumb';
import { CaptureButton, UploadingHint } from './CaptureButton';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import type { CaptureMethod } from '../../../api/ticket';
import { formatDateTime } from '../checklistDisplay';
import { passingPhotos } from '../photoQuality';
import { MAX_LIVE_PHOTOS } from './cameraSupport';
import { FailedPhotoNote } from './FailedPhotoNote';
import { isEarlierPhoto, photosInRound, useRoundStart } from './correctionRound';

interface ChecklistInstanceItemCardProps {
  item:       ChecklistInstanceItem;
  instanceId: string;
  canWork:    boolean;
  isLocked:   boolean;
}

const CONFIRM_TAP_MS = 3000;

export const ChecklistInstanceItemCard = memo(function ChecklistInstanceItemCard({ item, instanceId, canWork, isLocked }: ChecklistInstanceItemCardProps) {
  const setItemDone = useSetChecklistInstanceItemDoneMutation(instanceId);
  const uploadImages = useUploadChecklistInstanceImagesMutation(instanceId);
  const deleteImage = useDeleteChecklistInstanceImageMutation(instanceId);
  const isVideoItem = item.itemType === 'VIDEO_UPLOAD';
  const mediaWord = isVideoItem ? 'video' : 'photo';

  const roundStart = useRoundStart(item);
  const images = (item.images ?? []).filter(i => i.purpose === 'GENERAL');
  const clearImages = passingPhotos(images);
  const failedCount = images.length - clearImages.length;
  const photoRoom = Math.max(0, Math.min(item.maxImageCount ?? MAX_LIVE_PHOTOS, MAX_LIVE_PHOTOS) - photosInRound(clearImages, roundStart).length);
  const hasEarlier = roundStart !== null && images.some((img) => isEarlierPhoto(img, roundStart));
  const qualifying = item.requiresLivePhoto
    ? clearImages.filter(i => i.captureMethod === 'LIVE').length
    : clearImages.length;
  const photosSatisfied = item.requiredImageCount > 0 && qualifying >= item.requiredImageCount;
  const interactive = canWork && !isLocked;
  const canReopen = useCanReopen();
  const canToggle = interactive && (!item.isDone || canReopen);
  const [confirming, setConfirming] = useState(false);
  const lastPointer = useRef('');
  const awaitingConfirm = confirming && !item.isDone;

  useEffect(() => {
    if (!confirming) return undefined;
    const timer = setTimeout(() => setConfirming(false), CONFIRM_TAP_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  const handleFiles = (files: FileList | null, captureMethod: CaptureMethod) => {
    if (!files || !files.length) return;
    uploadImages.mutate({ itemId: item.id, files: Array.from(files), captureMethod });
  };

  const tick = () => {
    const viaTouch = lastPointer.current === 'touch';
    lastPointer.current = '';
    haptic('tap');
    if (!item.isDone && viaTouch && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setItemDone.mutate({ itemId: item.id, isDone: !item.isDone });
  };

  if (item.requiredImageCount === 0) {
    return (
      <button
        type="button"
        disabled={!canToggle}
        onPointerDown={(e) => { lastPointer.current = e.pointerType; }}
        onClick={tick}
        aria-pressed={item.isDone}
        aria-busy={setItemDone.isPending}
        title={interactive && !canToggle ? 'Done. Only an admin can reopen this.' : undefined}
        className={cn(
          PANEL_CLASS,
          'group flex items-center gap-3 p-3.5 sm:p-4 text-left transition-colors duration-200 ease-in-out outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 [-webkit-tap-highlight-color:transparent]',
          canToggle ? 'cursor-pointer hover:border-primary-500/50 active:bg-surface-hover/50' : interactive ? 'cursor-default' : 'cursor-not-allowed opacity-75',
          item.isDone && 'border-border/40 bg-surface/60',
          awaitingConfirm && 'border-primary-500 bg-primary-500/5',
        )}
      >
        <span
          className={cn(
            'flex items-center justify-center size-6 rounded-full border-2 shrink-0 transition-colors duration-200',
            item.isDone ? 'bg-success border-success text-white' : awaitingConfirm ? 'border-primary-500 text-primary-500' : 'border-text-light text-transparent group-hover:text-text-light/70',
          )}
        >
          <Check size={13} strokeWidth={3.25} />
        </span>
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <p className={`text-sm sm:t-card font-display font-medium leading-snug ${item.isDone ? 'line-through text-text-light' : 'text-text'}`}>
            {item.label}
          </p>
          <ItemSourceTag />
          {!item.isDone && itemRequirementBadges(item).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {itemRequirementBadges(item).map((badge) => (
                <IconChip key={badge.label} icon={badge.icon} tone={badge.tone} label={badge.label} title={badge.title} iconOnlyOnMobile />
              ))}
            </div>
          )}
          {awaitingConfirm && (
            <p className="t-meta font-display font-semibold text-primary-700 dark:text-primary-300">Tap again to confirm</p>
          )}
          {item.isDone && item.completedAt && (
            <p className="t-meta text-text-muted font-medium">Completed {formatDateTime(item.completedAt)}</p>
          )}
          {interactive && !canToggle && (
            <p className="hidden pointer-coarse:block t-meta text-text-muted">Done. Only an admin can reopen this.</p>
          )}
        </div>
      </button>
    );
  }

  const needMore = Math.max(0, item.requiredImageCount - qualifying);
  const blockedReason = uploadImages.isPending
    ? 'Wait for the upload to finish'
    : needMore > 0
      ? `Add ${needMore} more ${item.requiresLivePhoto ? 'live ' : ''}${mediaWord}${needMore === 1 ? '' : 's'}`
      : null;

  return (
    <ItemCardShell isLocked={isLocked}>
      <IconChip
        icon={isVideoItem ? Video : Camera}
        tone={photosSatisfied ? 'bg-success' : 'bg-warning'}
        className="self-start max-w-full"
        label={
          <>
            {qualifying}/{item.requiredImageCount} {mediaWord}{item.requiredImageCount !== 1 ? 's' : ''}
            {item.requiresLivePhoto ? ' (live only)' : ''}
            {item.maxImageCount != null ? ` · max ${item.maxImageCount}` : ''}
          </>
        }
      />

      <ChecklistItemCardHeader
        item={item}
        interactive={interactive}
        reopenPending={setItemDone.isPending}
        onReopen={() => setItemDone.mutate({ itemId: item.id, isDone: false })}
        hidePhotoBadge
      />

      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map(img => (
            <EvidenceThumb
              key={img.id}
              image={img}
              siblings={images}
              large={!(interactive && !item.isDone)}
              earlier={isEarlierPhoto(img, roundStart)}
              onDelete={interactive && !item.isDone ? deleteImage.mutate : undefined}
              deleting={deleteImage.isPending && deleteImage.variables === img.id}
            />
          ))}
        </div>
      )}

      {hasEarlier && interactive && !item.isDone && (
        <p className="t-meta font-medium text-text-muted">Earlier photos stay on record. New ones are added next to them.</p>
      )}

      <FailedPhotoNote count={failedCount} needsMore={!photosSatisfied} />

      {interactive && !item.isDone && (
        <div className="flex flex-col gap-2">
          <ItemError error={uploadImages.error} fallback="Couldn't upload that." />
          <ItemError error={setItemDone.error} fallback="Couldn't mark this done." />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CaptureButton
                icon={isVideoItem ? Video : Camera}
                label={isVideoItem ? 'Record video' : 'Take photo'}
                ariaLabel={`${isVideoItem ? 'Record video' : 'Take photo'}: ${item.label}`}
                live
                burst
                limit={photoRoom}
                accept={isVideoItem ? 'video/*' : 'image/*'}
                disabled={uploadImages.isPending || (!isVideoItem && photoRoom <= 0)}
                onFiles={handleFiles}
              />
              {!item.requiresLivePhoto && (
                <CaptureButton
                  icon={ImageUp}
                  label={isVideoItem ? 'Choose video' : 'Gallery'}
                  ariaLabel={`${isVideoItem ? 'Choose video' : 'Gallery photo'}: ${item.label}`}
                  live={false}
                  accept={isVideoItem ? 'video/*' : 'image/*'}
                  disabled={uploadImages.isPending}
                  onFiles={handleFiles}
                />
              )}
              {uploadImages.isPending && <UploadingHint progress={uploadImages.progress} />}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {blockedReason && !uploadImages.isPending && (
                <span id={`${item.id}-complete-hint`} className="t-meta font-display font-medium text-text-muted">{blockedReason}</span>
              )}
              <ItemActionButton
                disabled={!!blockedReason}
                aria-label={`Mark complete: ${item.label}`}
                aria-describedby={blockedReason && !uploadImages.isPending ? `${item.id}-complete-hint` : undefined}
                onClick={() => { haptic('tap'); setItemDone.mutate({ itemId: item.id, isDone: true }); }}
                isLoading={setItemDone.isPending}
              >
                Mark complete
              </ItemActionButton>
            </div>
          </div>
        </div>
      )}
    </ItemCardShell>
  );
});
