import { AsyncLocalStorage } from 'node:async_hooks';
import { config } from './config.js';

export class KaryaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'KaryaApiError';
  }
}

type Params = Record<string, string | number | boolean | undefined>;

let accessToken: string | null = config.token;

const requestToken = new AsyncLocalStorage<string>();

export const withToken = <T>(token: string, fn: () => T): T => requestToken.run(token, fn);

const currentToken = (): string | null => requestToken.getStore() ?? accessToken;

const messageFrom = (body: unknown, fallback: string): string => {
  if (body && typeof body === 'object') {
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
};

const request = async (path: string, init: RequestInit & { auth?: boolean } = {}): Promise<unknown> => {
  const { auth = true, ...rest } = init;
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Client-Source': 'mcp', ...(rest.headers as Record<string, string> | undefined) };
  if (rest.body) headers['Content-Type'] = 'application/json';
  const token = currentToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${config.apiUrl}${path}`, { ...rest, headers, signal: AbortSignal.timeout(config.timeoutMs) });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) throw new KaryaApiError(messageFrom(body, `KaryaOS answered ${response.status}.`), response.status);
  return body;
};

/** Sign-in calls made for someone connecting over OAuth. The API answers with a refresh token in the body (native
 * client) and rate-limits by the person's own IP, which the API trusts from the proxy hop in front of it. */
export const authCall = async <T>(path: string, body: unknown, clientIp?: string): Promise<T> =>
  (await request(path, {
    method: 'POST',
    auth: false,
    body: JSON.stringify(body),
    headers: { 'X-Client-Platform': 'native', ...(clientIp ? { 'X-Forwarded-For': clientIp } : {}) },
  })) as T;

const signIn = async (): Promise<void> => {
  if (!config.email || !config.password) {
    throw new KaryaApiError('The KaryaOS token expired. Set a fresh KARYA_TOKEN, or set KARYA_EMAIL and KARYA_PASSWORD so the server can sign in itself.', 401);
  }
  const body = (await request('/auth/login', { method: 'POST', auth: false, body: JSON.stringify({ email: config.email, password: config.password }) })) as {
    accessToken?: string;
    codeRequired?: boolean;
  } | null;
  if (body?.codeRequired) {
    throw new KaryaApiError('This account needs an email sign-in code, so it cannot sign in unattended. Use KARYA_TOKEN or a non-admin account.', 401);
  }
  if (!body?.accessToken) throw new KaryaApiError('KaryaOS sign-in did not return a token.', 401);
  accessToken = body.accessToken;
};

const send = async (method: 'PATCH' | 'POST', path: string, body: unknown): Promise<unknown> => {
  if (!currentToken()) await signIn();
  try {
    return await request(path, { method, body: JSON.stringify(body) });
  } catch (err) {
    if (err instanceof KaryaApiError && err.status === 401 && !requestToken.getStore() && config.email && config.password) {
      await signIn();
      return await request(path, { method, body: JSON.stringify(body) });
    }
    throw err;
  }
};

export const apiPatch = (path: string, body: unknown) => send('PATCH', path, body);

export const apiGet = async <T = unknown>(path: string, params: Params = {}): Promise<T> => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') query.set(key, String(value));
  const target = query.size ? `${path}?${query.toString()}` : path;
  if (!currentToken()) await signIn();
  try {
    return (await request(target)) as T;
  } catch (err) {
    if (err instanceof KaryaApiError && err.status === 401 && !requestToken.getStore() && config.email && config.password) {
      await signIn();
      return (await request(target)) as T;
    }
    throw err;
  }
};
