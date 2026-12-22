import { phoneNeedsInAppCamera } from '../../../lib/cameraRecovery';

export const MAX_LIVE_PHOTOS = 25;

export type CameraFacing = 'environment' | 'user';

export const isTouchPhone = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Computers always use the camera inside the app. Phones keep their own camera app, unless it would push the browser out of memory. */
export const canUseInAppCamera = (accept: string) =>
  accept.startsWith('image')
  && typeof navigator !== 'undefined'
  && !!navigator.mediaDevices?.getUserMedia
  && (!isTouchPhone() || phoneNeedsInAppCamera());

export const toFileList = (files: readonly File[]): FileList => {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer.files;
};
