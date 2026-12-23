import { tokenStore } from '../lib/tokenStore';
import { viewAsStore } from '../lib/viewAsStore';
import { tokenExpiresAt } from '../lib/tokenExpiry';

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5050';

const REFRESH_ATTEMPTS = 3;
const MAX_RETRY_WAIT_MS = 5000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const refreshAccessToken = (staleToken: string | null): Promise<string | null> => {
  const doRefresh = async (): Promise<string | null> => {
    const latest = tokenStore.get();
    if (latest && latest !== staleToken) return latest;

    for (let attempt = 1; attempt <= REFRESH_ATTEMPTS; attempt++) {
      let waitMs = 500 * attempt;
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
        if (res.status === 401 || res.status === 403) return null;
        if (res.ok) {
          const data = await res.json();
          const newToken = data?.accessToken as string | undefined;
          if (newToken) {
            tokenStore.set(newToken);
            return newToken;
          }
        }
        const retryAfter = Number(res.headers.get('Retry-After'));
        if (Number.isFinite(retryAfter) && retryAfter > 0) waitMs = Math.min(retryAfter * 1000, MAX_RETRY_WAIT_MS);
      } catch {
      }
      if (attempt < REFRESH_ATTEMPTS) await sleep(waitMs);
    }
    throw new ApiError('The server is busy. Please try again in a moment.', 503);
  };

  if ('locks' in navigator) {
    return navigator.locks.request('tm-auth-refresh', doRefresh);
  }
  return doRefresh();
};

/** Renew this long before expiry, so a request never goes out with a token that dies in flight. */
const EARLY_REFRESH_MS = 60_000;

/**
 * The current access token, renewed first when it is about to expire. Requests then never hit a 401
 * just because the short-lived token ran out; the 401 path stays as the backup (e.g. after sleep).
 */
export const freshToken = async (): Promise<string | null> => {
  const token = tokenStore.get();
  if (!token) return null;
  const expiresAt = tokenExpiresAt(token);
  if (expiresAt === null || expiresAt - Date.now() > EARLY_REFRESH_MS) return token;
  try {
    return (await refreshAccessToken(token)) ?? token;
  } catch {
    return token;
  }
};

export class ApiError extends Error {
  status: number;
  retryAfterMs?: number;
  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const retryAfterMsOf = (res: Response): number | undefined => {
  const seconds = Number(res.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
};

const forceLogout = () => {
  fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
  localStorage.removeItem('tm-user');
  tokenStore.set(null);
  window.location.href = '/login';
};

const TRANSIENT_STATUSES = new Set([502, 503, 504]);
const MAX_REQUEST_RETRIES = 2;
const inFlightGets = new Map<string, Promise<unknown>>();

const backoffDelay = (attempt: number, retryAfterMs?: number) => {
  if (retryAfterMs && retryAfterMs > 0) return Math.min(retryAfterMs, 5000);
  return Math.min(350 * Math.pow(2, attempt) + Math.random() * 200, 3500);
};

const MAX_LIMIT_WAIT_MS = 60_000;

/**
 * How long to wait after a 429, or null when waiting will not help (the sign-in limits last many minutes and name no
 * time). The server refuses these before doing any work, so a save can go again as safely as a read.
 */
const limitWaitMs = (status: number, retryAfterMs?: number): number | null =>
  status === 429 && retryAfterMs && retryAfterMs <= MAX_LIMIT_WAIT_MS ? retryAfterMs + Math.random() * 1000 : null;

export const apiFetch = async <T>(path: string, options: RequestInit = {}): Promise<T> => {
  const method = (options.method ?? 'GET').toUpperCase();
  const isAuthEndpoint = path.startsWith('/auth/');
  const previewId = isAuthEndpoint || path.startsWith('/view-as/') ? null : viewAsStore.get();
  if (previewId && !['GET', 'HEAD'].includes(method)) {
    throw new ApiError('You are previewing someone else’s account, so nothing can be changed. Exit the preview first.', 403);
  }

  // Deduplicate identical in-flight GET requests
  const token = isAuthEndpoint ? tokenStore.get() : await freshToken();
  const isGet = method === 'GET';
  const dedupKey = isGet ? `${path}::${token ?? 'anon'}::${previewId ?? 'direct'}` : null;
  if (dedupKey && inFlightGets.has(dedupKey)) {
    return inFlightGets.get(dedupKey) as Promise<T>;
  }

  const exec = async (): Promise<T> => {
    const isFormData = options.body instanceof FormData;

    const doFetch = (t: string | null) => {
      // 30-second defensive timeout signal
      let timeoutSignal: AbortSignal | undefined;
      try {
        if (!options.signal && typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal) {
          timeoutSignal = AbortSignal.timeout(30000);
        }
      } catch {
        // Fallback for browsers without AbortSignal.timeout
      }

      return fetch(`${API_BASE}${path}`, {
        ...options,
        signal: options.signal ?? timeoutSignal,
        credentials: 'include',
        headers: {
          ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
          ...(t ? { Authorization: `Bearer ${t}` } : {}),
          ...(previewId ? { 'X-View-As': previewId } : {}),
          ...options.headers,
        },
      });
    };

    let attempt = 0;
    while (true) {
      let res: Response;
      try {
        res = await doFetch(token);
      } catch {
        if (attempt < MAX_REQUEST_RETRIES && (isGet || method === 'HEAD')) {
          attempt++;
          await sleep(backoffDelay(attempt));
          continue;
        }
        throw new ApiError("Couldn't reach the server. Check your connection and try again.", 0);
      }

      if (res.status === 401 && token && !isAuthEndpoint) {
        const newToken = await refreshAccessToken(token);
        if (newToken) {
          res = await doFetch(newToken);
        } else {
          forceLogout();
          throw new ApiError('Your session has ended. Please sign in again.', 401);
        }
      }

      const limitWait = limitWaitMs(res.status, retryAfterMsOf(res));
      if (limitWait !== null && attempt < MAX_REQUEST_RETRIES) {
        attempt++;
        await sleep(limitWait);
        continue;
      }

      // Retry on transient server overloads (502, 503, 504) for idempotent requests
      if (TRANSIENT_STATUSES.has(res.status) && attempt < MAX_REQUEST_RETRIES && (isGet || method === 'HEAD')) {
        attempt++;
        const wait = backoffDelay(attempt, retryAfterMsOf(res));
        await sleep(wait);
        continue;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(data?.message ?? 'Something went wrong. Please try again.', res.status, retryAfterMsOf(res));
      return data as T;
    }
  };

  const promise = exec();
  if (dedupKey) {
    inFlightGets.set(dedupKey, promise);
    promise.finally(() => inFlightGets.delete(dedupKey));
  }

  return promise;
};

export type UploadProgress = (fraction: number) => void;

type XhrResult = { status: number; data: { message?: string } | null; retryAfterMs?: number };

const parseBody = (text: string): XhrResult['data'] => {
  try {
    return JSON.parse(text) as XhrResult['data'];
  } catch {
    return null;
  }
};

const xhrPost = (path: string, body: FormData, token: string | null, previewId: string | null, onProgress?: UploadProgress): Promise<XhrResult> =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);
    xhr.withCredentials = true;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (previewId) xhr.setRequestHeader('X-View-As', previewId);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      const data = parseBody(xhr.responseText);
      const seconds = Number(xhr.getResponseHeader('Retry-After'));
      resolve({ status: xhr.status, data, retryAfterMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined });
    };
    const failed = () => reject(new ApiError("Couldn't reach the server. Check your connection and try again.", 0));
    xhr.onerror = failed;
    xhr.ontimeout = failed;
    xhr.send(body);
  });

export const apiUpload = async <T>(path: string, body: FormData, onProgress?: UploadProgress): Promise<T> => {
  const previewId = viewAsStore.get();
  if (previewId) {
    throw new ApiError('You are previewing someone else’s account, so nothing can be changed. Exit the preview first.', 403);
  }
  const token = await freshToken();
  let res = await xhrPost(path, body, token, null, onProgress);
  if (res.status === 401 && token) {
    const newToken = await refreshAccessToken(token);
    if (!newToken) {
      forceLogout();
      throw new ApiError('Your session has ended. Please sign in again.', 401);
    }
    res = await xhrPost(path, body, newToken, null, onProgress);
  }
  const limitWait = limitWaitMs(res.status, res.retryAfterMs);
  if (limitWait !== null) {
    await sleep(limitWait);
    res = await xhrPost(path, body, tokenStore.get(), null, onProgress);
  }
  if (res.status < 200 || res.status >= 300) {
    throw new ApiError(res.data?.message ?? 'Something went wrong. Please try again.', res.status, res.retryAfterMs);
  }
  return res.data as T;
};

export type SummaryScope = 'mine' | 'visible';

export type PendingApprovalPreview<T> = { rows: T[]; total: number; over24h: number };
