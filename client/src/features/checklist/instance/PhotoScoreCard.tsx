import { Camera, Check, ImageUp } from 'lucide-react';
import { haptic } from '../../../lib/haptics';
import {
  useDeleteChecklistInstanceImageMutation,
  useSetChecklistInstanceItemDoneMutation,
  useUploadChecklistInstanceImagesMutation,
} from '../hook';
import { IconChip } from '../../../components';
import { cn } from '@/lib/utils';
import { ChecklistItemCardHeader } from './ChecklistItemCardHeader';
import { ItemCardShell } from './ItemCardShell';
import { ItemError } from './ItemError';
import { EvidenceThumb } from './EvidenceThumb';
import { CaptureButton, UploadingHint } from './CaptureButton';
import { FailedPhotoNote } from './FailedPhotoNote';
import { ScoreButtons } from './ScoreButtons';
import { MAX_LIVE_PHOTOS } from './cameraSupport';
import { isEarlierPhoto, photosInRound, useRoundStart } from './correctionRound';
import { passingPhotos } from '../photoQuality';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import type { CaptureMethod } from '../../../api/ticket';

interface PhotoScoreCardProps {
  item:       ChecklistInstanceItem;
  instanceId: string;
  canWork:    boolean;
  isLocked:   boolean;
}

/** A rating question with photos: take the photos, then give the question one score. */
export const PhotoScoreCard = ({ item, instanceId, canWork, isLocked }: PhotoScoreCardProps) => {
  const setItemDone = useSetChecklistInstanceItemDoneMutation(instanceId);
  const uploadImages = useUploadChecklistInstanceImagesMutation(instanceId);
  const deleteImage = useDeleteChecklistInstanceImageMutation(instanceId);

  const scale = item.ratingScale ?? 5;
  const roundStart = useRoundStart(item);
  const images = (item.images ?? []).filter((i) => i.purpose === 'GENERAL');
  const clear = passingPhotos(images);
  const failedCount = images.length - clear.length;
  const qualifying = item.requiresLivePhoto ? clear.filter((i) => i.captureMethod === 'LIVE').length : clear.length;
  const needMore = Math.max(0, item.requiredImageCount - qualifying);
  const photoRoom = Math.max(0, Math.min(item.maxImageCount ?? MAX_LIVE_PHOTOS, MAX_LIVE_PHOTOS) - photosInRound(clear, roundStart).length);
  const interactive = canWork && !isLocked;
  const addingPhotos = interactive && !item.isDone;
  // Scoring waits for the photos: once scored the question is done, and a done question takes no more photos.
  const canScore = interactive && needMore === 0 && !uploadImages.isPending;
  const score = item.isDone ? item.numericValue ?? null : null;
  const percent = score != null ? Math.round((score / scale) * 100) : 0;

  const handleFiles = (files: FileList | null, captureMethod: CaptureMethod) => {
    if (!files || !files.length) return;
    uploadImages.mutate({ itemId: item.id, files: Array.from(files), captureMethod });
  };

  const submit = (value: number) => {
    if (!canScore || setItemDone.isPending || (item.isDone && item.numericValue === value)) return;
    haptic('tap');
    setItemDone.mutate({ itemId: item.id, isDone: true, numericValue: value });
  };

  return (
    <ItemCardShell isLocked={isLocked}>
      <ChecklistItemCardHeader
        item={item}
        interactive={interactive}
        reopenPending={setItemDone.isPending}
        onReopen={() => setItemDone.mutate({ itemId: item.id, isDone: false, numericValue: item.numericValue ?? undefined })}
        hidePhotoBadge
      />

      <ItemError error={uploadImages.error} fallback="Couldn't upload that." />
      <ItemError error={setItemDone.error} fallback="Couldn't save that score." />

      <ul className="flex flex-wrap gap-1.5" aria-label="Needed for this question">
        <li>
          <IconChip
            icon={needMore === 0 ? Check : Camera}
            tone={needMore === 0 ? 'bg-success-strong' : 'bg-gold-deep'}
            label={`${qualifying}/${item.requiredImageCount} ${item.requiresLivePhoto ? 'live ' : ''}${item.requiredImageCount === 1 ? 'photo' : 'photos'}${item.maxImageCount != null ? ` · max ${item.maxImageCount}` : ''}`}
          />
        </li>
        {setItemDone.isPending && <li><IconChip icon={false} label="Saving" /></li>}
      </ul>

      {(images.length > 0 || addingPhotos) && (
        <div className="flex flex-col gap-2">
          {images.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {images.map((img) => {
                const earlier = isEarlierPhoto(img, roundStart);
                return (
                  <EvidenceThumb
                    key={img.id}
                    image={img}
                    siblings={images}
                    large
                    earlier={earlier}
                    onDelete={addingPhotos && !earlier ? deleteImage.mutate : undefined}
                    deleting={deleteImage.isPending && deleteImage.variables === img.id}
                  />
                );
              })}
            </div>
          )}
          <FailedPhotoNote count={failedCount} needsMore={needMore > 0} />
          {addingPhotos && (
            <div className="flex flex-col gap-2">
              <div className={cn('grid gap-2 sm:max-w-lg', item.requiresLivePhoto ? 'grid-cols-1' : 'grid-cols-2')}>
                <CaptureButton icon={Camera} label={clear.length > 0 ? 'Add photo' : 'Take photo'} ariaLabel={`${clear.length > 0 ? 'Add another photo' : 'Take photo'}: ${item.label}`} live surface block burst limit={photoRoom} accept="image/*" disabled={uploadImages.isPending || photoRoom <= 0} onFiles={handleFiles} />
                {!item.requiresLivePhoto && (
                  <CaptureButton icon={ImageUp} label="Gallery" ariaLabel={`Gallery photo: ${item.label}`} live={false} surface block accept="image/*" disabled={uploadImages.isPending || photoRoom <= 0} onFiles={handleFiles} />
                )}
              </div>
              {uploadImages.isPending && <UploadingHint progress={uploadImages.progress} />}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <ScoreButtons value={score} scale={scale} interactive={canScore && !setItemDone.isPending} subject={item.label} onScore={submit} />
        {score != null ? (
          <div className="flex items-center gap-2.5 sm:max-w-lg">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={scale}
              aria-valuenow={score}
              aria-label={`Score ${score} of ${scale}`}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover"
            >
              <div
                className={cn('h-full w-full origin-left rounded-full transition-transform duration-500 ease-out', percent >= 80 ? 'bg-success' : percent >= 50 ? 'bg-primary-500' : 'bg-danger')}
                style={{ transform: `scaleX(${percent / 100})` }}
              />
            </div>
            <span className="shrink-0 t-meta font-bold tabular-nums text-text-muted">{score}/{scale} · {percent}%</span>
          </div>
        ) : interactive && needMore > 0 && (
          <p className="t-meta font-display font-medium text-text-muted">Add {needMore} more {needMore === 1 ? 'photo' : 'photos'}, then score it.</p>
        )}
      </div>
    </ItemCardShell>
  );
};
