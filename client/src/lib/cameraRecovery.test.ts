import { beforeEach, describe, expect, it, vi } from 'vitest';
import { noteCameraOpened, phoneNeedsInAppCamera, takeLostCapture } from './cameraRecovery';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile';
let input: EventTarget;

const phone = (userAgent: string, deviceMemory?: number) => vi.stubGlobal('navigator', { userAgent, deviceMemory });

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  input = new EventTarget();
  phone(ANDROID, 8);
});

describe('camera recovery', () => {
  it('spots a photo lost when the page restarts, once, and moves the phone to the in-app camera', () => {
    expect(phoneNeedsInAppCamera()).toBe(false);
    noteCameraOpened(input, 'photo');
    expect(takeLostCapture()).toBe('photo');
    expect(takeLostCapture()).toBeNull();
    expect(phoneNeedsInAppCamera()).toBe(true);
  });

  it('stays quiet when the photo arrived, was cancelled, or the page survived', () => {
    const endings = [
      () => input.dispatchEvent(new Event('change')),
      () => input.dispatchEvent(new Event('cancel')),
      () => document.dispatchEvent(new Event('visibilitychange')),
    ];
    for (const end of endings) {
      noteCameraOpened(input, 'photo');
      end();
      expect(takeLostCapture()).toBeNull();
    }
    expect(phoneNeedsInAppCamera()).toBe(false);
  });

  it('ignores an old note', () => {
    noteCameraOpened(input, 'photo');
    expect(takeLostCapture(Date.now() + 60 * 60_000)).toBeNull();
  });

  it('uses the in-app camera on low-memory Android phones only', () => {
    phone(ANDROID, 4);
    expect(phoneNeedsInAppCamera()).toBe(true);
    phone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    expect(phoneNeedsInAppCamera()).toBe(false);
  });
});
