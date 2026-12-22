import { useEffect } from 'react';
import { toast } from 'sonner';
import { takeLostCapture } from './cameraRecovery';

export const useCameraRecovery = () => {
  useEffect(() => {
    const lost = takeLostCapture();
    if (!lost) return;
    // The toaster mounts after this component, and a toast sent before it is ready never shows.
    window.setTimeout(() => toast.error(lost === 'photo' ? 'The photo was not saved' : 'The video was not saved', {
      id: 'lost-capture',
      duration: 12_000,
      description: lost === 'photo'
        ? 'Your phone ran low on memory. Take it again: the camera now opens inside the app.'
        : 'Your phone ran low on memory. Close other apps and record it again.',
    }));
  }, []);
};
