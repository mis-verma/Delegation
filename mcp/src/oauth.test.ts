import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

// A stand-in KaryaOS API: one normal account, one admin that needs an emailed code, rotating refresh tokens.
const fakeJwt = (sub: string, ttlSeconds = 900) =>
  [{ alg: 'HS256' }, { sub, exp: Math.floor(Date.now() / 1000) + ttlSeconds }, 'sig']
    .map((part) => (typeof part === 'string' ? part : Buffer.from(JSON.stringify(part)).toString('base64url')))
    .join('.');

const apiSeen: { path: string; auth?: string; native?: string; forwardedFor?: string }[] = [];
const liveRefresh = new Set<string>();
let refreshCount = 0;
// Long and distinctive, so a sealed (random base64) token can never contain it by chance.
const RAW_REFRESH_PREFIX = 'karyaos-raw-refresh-';

const session = (sub: string) => {
  const refreshToken = `${RAW_REFRESH_PREFIX}${++refreshCount}`;
  liveRefresh.add(refreshToken);
  return { accessToken: fakeJwt(sub), refreshToken, user: { mustChangePassword: false } };
};

const api: Server = createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
  req.on('end', () => {
    const body = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const path = (req.url ?? '').split('?')[0];
    apiSeen.push({ path, auth: req.headers.authorization, native: req.headers['x-client-platform'] as string, forwardedFor: req.headers['x-forwarded-for'] as string });
    const json = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (path === '/auth/login') {
      if (body.email === 'staff@example.com' && body.password === 'right') return json(200, session('staff'));
      if (body.email === 'admin@example.com' && body.password === 'right') return json(200, { codeRequired: true, challenge: 'ch1', emailHint: 'a***@example.com' });
      return json(401, { message: 'Invalid credentials' });
    }
    if (path === '/auth/login/verify') return body.challenge === 'ch1' && body.code === '123456' ? json(200, session('admin')) : json(401, { message: 'Invalid code' });
    if (path === '/auth/refresh') {
      if (!liveRefresh.delete(body.refreshToken)) return json(401, { message: 'Invalid refresh token' });
      return json(200, session('staff'));
    }
    if (path === '/auth/logout') {
      liveRefresh.delete(body.refreshToken);
      return json(200, { success: true });
    }
    if (path === '/tickets') return json(200, { data: [{ id: 't1', title: 'Fix lights', status: 'OPEN' }], meta: { total: 1 } });
    json(404, { message: 'Not found' });
  });
});

let mcp: Server;
let base = '';
let createProvider: () => Promise<unknown>;
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

before(async () => {
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  process.env.KARYA_API_URL = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  process.env.MCP_OAUTH_SECRET = 'test-only-secret-not-real-0123456789abcdef';
  process.env.MCP_PUBLIC_URL = 'http://localhost:8787';
  const { createApp } = await import('./httpApp.js');
  const { KaryaOAuthProvider } = await import('./oauthProvider.js');
  const { loadOAuthKeys } = await import('./oauthKeys.js');
  createProvider = async () => new KaryaOAuthProvider(loadOAuthKeys(), false);
  mcp = createApp(new KaryaOAuthProvider(loadOAuthKeys(), false)).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => mcp.once('listening', resolve));
  base = `http://127.0.0.1:${(mcp.address() as AddressInfo).port}`;
});

after(() => {
  mcp.close();
  api.close();
});

const form = (values: Record<string, string>) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(values).toString(),
  redirect: 'manual' as const,
});

const register = async () => {
  const res = await fetch(`${base}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ redirect_uris: [REDIRECT], client_name: 'Claude', token_endpoint_auth_method: 'client_secret_post', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
  });
  assert.equal(res.status, 201);
  return (await res.json()) as { client_id: string; client_secret: string; client_secret_expires_at: number };
};

const pkce = () => {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};

const openLogin = async (clientId: string, challenge: string) => {
  const url = new URL(`${base}/authorize`);
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: 'S256', state: 'st-1' })) url.searchParams.set(k, v);
  const res = await fetch(url, { redirect: 'manual' });
  assert.equal(res.status, 200);
  const html = await res.text();
  const request = /name="request" value="([^"]+)"/.exec(html)?.[1];
  assert.ok(request, 'login page carries the signed request');
  assert.match(res.headers.get('content-security-policy') ?? '', /form-action 'self' https:\/\/claude\.ai/);
  return { html, request: request.replace(/&amp;/g, '&') };
};

const codeFrom = (res: Response) => {
  assert.equal(res.status, 302);
  const location = new URL(res.headers.get('location') ?? '');
  assert.equal(`${location.origin}${location.pathname}`, REDIRECT);
  assert.equal(location.searchParams.get('state'), 'st-1');
  return location.searchParams.get('code') ?? '';
};

const token = (values: Record<string, string>) => fetch(`${base}/token`, form(values));

const rpc = (accessToken: string | null, body: unknown) =>
  fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(body),
  });

test('discovery points clients at this server', async () => {
  const resource = (await (await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).json()) as { resource: string; authorization_servers: string[] };
  assert.equal(resource.resource, 'http://localhost:8787/mcp');
  assert.deepEqual(resource.authorization_servers, ['http://localhost:8787/']);
  const meta = (await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json()) as Record<string, unknown>;
  assert.equal(meta.registration_endpoint, 'http://localhost:8787/register');
  assert.deepEqual(meta.code_challenge_methods_supported, ['S256']);

  const unauth = await rpc(null, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(unauth.status, 401);
  assert.match(unauth.headers.get('www-authenticate') ?? '', /resource_metadata="http:\/\/localhost:8787\/\.well-known\/oauth-protected-resource\/mcp"/);
});

test('full sign-in: register, log in, exchange the code, call tools, refresh', async () => {
  const client = await register();
  assert.ok(client.client_id.startsWith('kc_'));
  assert.equal(client.client_secret_expires_at, 0, 'secret never expires');
  const { verifier, challenge } = pkce();
  const { request } = await openLogin(client.client_id, challenge);

  const wrong = await fetch(`${base}/login`, form({ request, email: 'staff@example.com', password: 'nope' }));
  assert.equal(wrong.status, 400);
  assert.match(await wrong.text(), /Email or password is wrong/);

  const code = codeFrom(await fetch(`${base}/login`, form({ request, email: 'staff@example.com', password: 'right' })));
  const login = apiSeen.findLast((call) => call.path === '/auth/login');
  assert.equal(login?.native, 'native');
  assert.ok(login?.forwardedFor, 'the person’s IP is passed on for rate limiting');

  const badVerifier = await token({ grant_type: 'authorization_code', code, code_verifier: 'x'.repeat(43), client_id: client.client_id, client_secret: client.client_secret, redirect_uri: REDIRECT });
  assert.equal(badVerifier.status, 400);

  const exchanged = await token({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: client.client_id, client_secret: client.client_secret, redirect_uri: REDIRECT });
  assert.equal(exchanged.status, 200);
  const tokens = (await exchanged.json()) as { access_token: string; refresh_token: string; expires_in: number };
  assert.ok(tokens.refresh_token.startsWith('kr_'));
  assert.ok(!tokens.refresh_token.includes(RAW_REFRESH_PREFIX), 'the KaryaOS refresh token is sealed');
  assert.ok(tokens.expires_in > 800 && tokens.expires_in <= 900);

  const replay = await token({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: client.client_id, client_secret: client.client_secret, redirect_uri: REDIRECT });
  assert.equal(replay.status, 400, 'a code works once');

  const list = (await (await rpc(tokens.access_token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).json()) as { result: { tools: { name: string }[] } };
  const names = list.result.tools.map((tool) => tool.name);
  assert.ok(names.includes('list_tickets'));
  assert.ok(!names.includes('approve_item'), 'read-only by default');

  const call = (await (await rpc(tokens.access_token, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_tickets', arguments: {} } })).json()) as { result: { content: { text: string }[] } };
  assert.match(call.result.content[0].text, /Fix lights/);
  assert.equal(apiSeen.findLast((c) => c.path === '/tickets')?.auth, `Bearer ${tokens.access_token}`, 'tools run as the signed-in person');

  const refreshed = await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: client.client_id, client_secret: client.client_secret });
  assert.equal(refreshed.status, 200);
  const next = (await refreshed.json()) as { access_token: string; refresh_token: string };
  assert.notEqual(next.refresh_token, tokens.refresh_token);

  const reused = await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: client.client_id, client_secret: client.client_secret });
  assert.equal(reused.status, 400, 'a rotated refresh token is refused');

  const other = await register();
  const stolen = await token({ grant_type: 'refresh_token', refresh_token: next.refresh_token, client_id: other.client_id, client_secret: other.client_secret });
  assert.equal(stolen.status, 400, 'a refresh token only works for its own client');

  const noSecret = await token({ grant_type: 'refresh_token', refresh_token: next.refresh_token, client_id: client.client_id });
  assert.equal(noSecret.status, 400);
});

test('admin sign-in asks for the emailed code', async () => {
  const client = await register();
  const { verifier, challenge } = pkce();
  const { request } = await openLogin(client.client_id, challenge);
  const codePage = await fetch(`${base}/login`, form({ request, email: 'admin@example.com', password: 'right' }));
  const html = await codePage.text();
  assert.match(html, /a\*\*\*@example\.com/);
  const challengeToken = /name="challenge" value="([^"]+)"/.exec(html)?.[1] ?? '';

  const wrong = await fetch(`${base}/login/code`, form({ request, challenge: challengeToken, code: '000000' }));
  assert.equal(wrong.status, 400);
  assert.match(await wrong.text(), /wrong or expired/);

  const code = codeFrom(await fetch(`${base}/login/code`, form({ request, challenge: challengeToken, code: '123456' })));
  const exchanged = await token({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: client.client_id, client_secret: client.client_secret, redirect_uri: REDIRECT });
  assert.equal(exchanged.status, 200);
});

test('a tampered or unknown sign-in request is refused', async () => {
  const res = await fetch(`${base}/login`, form({ request: 'eyJ4IjoxfQ.forged', email: 'staff@example.com', password: 'right' }));
  assert.equal(res.status, 400);
  assert.match(await res.text(), /Sign-in expired/);

  const unknown = await fetch(`${base}/authorize?response_type=code&client_id=kc_bogus.sig&redirect_uri=${encodeURIComponent(REDIRECT)}&code_challenge=abc&code_challenge_method=S256`, { redirect: 'manual' });
  assert.equal(unknown.status, 400);
});

test('clients survive a restart because nothing is stored', async () => {
  const client = await register();
  const fresh = (await createProvider()) as { clientsStore: { getClient: (id: string) => Promise<{ client_secret?: string } | undefined> } };
  const found = await fresh.clientsStore.getClient(client.client_id);
  assert.equal(found?.client_secret, client.client_secret);
});

test('public clients (no secret) work too', async () => {
  const res = await fetch(`${base}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ redirect_uris: ['http://localhost:33418/callback'], client_name: 'Claude Code', token_endpoint_auth_method: 'none' }),
  });
  const client = (await res.json()) as { client_id: string; client_secret?: string };
  assert.equal(client.client_secret, undefined);
});
