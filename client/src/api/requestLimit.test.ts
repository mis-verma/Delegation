import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Tests run in Node: give tokenStore the bits of the browser it touches at import time.
vi.hoisted(() => {
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
    window: { addEventListener: () => {} },
  });
});

import { apiFetch } from './http';

const refused = (retryAfter?: string) => new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429, headers: retryAfter ? { 'Retry-After': retryAfter } : {} });
const saved = () => new Response(JSON.stringify({ success: true }), { status: 200 });
const approve = () => apiFetch('/checklist-instances/run1/verify', { method: 'PATCH', body: '{}' });

describe('a request over the limit', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('waits as long as the server asks, then saves', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(refused('12')).mockImplementation(async () => saved());
    vi.stubGlobal('fetch', fetchMock);
    const result = approve();
    await vi.advanceTimersByTimeAsync(11_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_500);
    await expect(result).resolves.toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([undefined, '900'])('fails at once when waiting will not help (Retry-After: %s)', async (retryAfter) => {
    const fetchMock = vi.fn().mockResolvedValue(refused(retryAfter));
    vi.stubGlobal('fetch', fetchMock);
    await expect(approve()).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
