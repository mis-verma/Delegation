import { useRef, useState, type ReactNode } from 'react';
import { noteCameraOpened } from '../../../lib/cameraRecovery';
import { LiveCameraDialog } from './LiveCameraDialog';
import { canUseInAppCamera, isTouchPhone, toFileList } from './cameraSupport';
import type { CaptureMethod } from '../../../api/ticket';

interface LivePhotoTriggerProps {
  className: string;
  onFiles: (files: FileList | null, method: CaptureMethod) => void;
  children: ReactNode;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  burst?: boolean;
  limit?: number;
}

export const LivePhotoTrigger = ({ className, onFiles, children, accept = 'image/*', multiple = true, disabled = false, ariaLabel, burst = false, limit }: LivePhotoTriggerProps) => {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inApp = canUseInAppCamera(accept);
  const onPhone = isTouchPhone();

  const cameraInput = (
    <input
      ref={inputRef}
      type="file"
      accept={accept}
      capture="environment"
      multiple={multiple}
      disabled={disabled}
      aria-label={inApp ? undefined : ariaLabel}
      aria-hidden={inApp || undefined}
      tabIndex={inApp ? -1 : undefined}
      className="sr-only"
      onClick={(e) => noteCameraOpened(e.currentTarget, accept.startsWith('video') ? 'video' : 'photo')}
      onChange={(e) => {
        // A computer ignores "capture" and opens a file picker, so only a phone's photo counts as live.
        onFiles(e.target.files, onPhone || !inApp ? 'LIVE' : 'GALLERY');
        e.target.value = '';
      }}
    />
  );

  if (!inApp) {
    return (
      <label className={className} aria-disabled={disabled || undefined}>
        {children}
        {cameraInput}
      </label>
    );
  }

  const canFallBack = burst || onPhone;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} disabled={disabled} aria-label={ariaLabel}>
        {children}
      </button>
      {canFallBack && cameraInput}
      {open && (
        <LiveCameraDialog
          open
          multi={burst}
          limit={limit}
          onClose={() => setOpen(false)}
          onCapture={(file) => onFiles(toFileList([file]), 'LIVE')}
          onDone={(files) => onFiles(toFileList(files), 'LIVE')}
          onFallback={canFallBack ? () => { setOpen(false); inputRef.current?.click(); } : undefined}
        />
      )}
    </>
  );
};
