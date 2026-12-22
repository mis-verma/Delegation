/**
 * Opening the phone's own camera app puts the browser in the background. A phone short of memory then closes the
 * browser, and the page starts again without the photo. We note when the camera opens; if the page starts while the
 * note is still there, the photo was lost, and this phone uses the camera inside the app from then on.
 */
const OPENED_KEY = 'tm-camera-opened';
const IN_APP_KEY = 'tm-camera-in-app';
const RECENT_MS = 15 * 60_000;
/** Chrome rounds this down, so 4 also covers 6 GB phones. */
const LOW_MEMORY_GB = 4;

export type LostCapture = 'photo' | 'video';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage is blocked or full: the photo still works, only the note is missing.
  }
};

const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/** Call as the file input opens the camera. The note goes away on a photo, on cancel, or on coming back to this same page. */
export const noteCameraOpened = (input: EventTarget, kind: LostCapture) => {
  if (!isAndroid()) return;
  write(OPENED_KEY, `${kind}:${Date.now()}`);
  const done = new AbortController();
  const close = () => {
    done.abort();
    write(OPENED_KEY, null);
  };
  input.addEventListener('change', close, { signal: done.signal });
  input.addEventListener('cancel', close, { signal: done.signal });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') close(); }, { signal: done.signal });
};

/** Call once when the app starts. */
export const takeLostCapture = (now = Date.now()): LostCapture | null => {
  const note = read(OPENED_KEY);
  if (!note) return null;
  write(OPENED_KEY, null);
  const [kind, openedAt] = note.split(':');
  const age = now - Number(openedAt);
  if (!(age >= 0 && age <= RECENT_MS)) return null;
  write(IN_APP_KEY, '1');
  return kind === 'video' ? 'video' : 'photo';
};

/** Android phones with little memory, or ones that already lost a photo this way. Others keep their own camera app. */
export const phoneNeedsInAppCamera = (): boolean => {
  if (!isAndroid()) return false;
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  return (deviceMemory !== undefined && deviceMemory <= LOW_MEMORY_GB) || read(IN_APP_KEY) === '1';
};
