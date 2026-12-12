import express, { type NextFunction, type Request, type Response } from 'express';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { getOAuthProtectedResourceMetadataUrl, mcpAuthRouter } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { authCall, KaryaApiError, withToken } from './api.js';
import { config } from './config.js';
import { renderCode, renderLogin, renderMessage } from './loginPage.js';
import { KaryaOAuthProvider, type KaryaSession, type LoginRequest } from './oauthProvider.js';
import { buildServer } from './server.js';

export const PORT = Number(process.env.PORT ?? 8787);
export const PUBLIC_URL = new URL(process.env.MCP_PUBLIC_URL?.trim() || `http://localhost:${PORT}`);
export const MCP_URL = new URL('/mcp', PUBLIC_URL);

type LoginAnswer = KaryaSession & { user?: { mustChangePassword?: boolean } };
type CodeChallenge = { codeRequired: true; challenge: string; emailHint?: string };

const rpcError = (res: Response, status: number, message: string) =>
  res.status(status).json({ jsonrpc: '2.0', error: { code: -32000, message }, id: null });

const field = (body: unknown, name: string): string => {
  const value = (body as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' ? value : '';
};

const loginError = (err: unknown): string => {
  if (err instanceof KaryaApiError) {
    if (err.status === 401) return 'Email or password is wrong.';
    if (err.status === 400 || err.status === 429) return err.message;
  }
  return 'KaryaOS could not be reached. Try again in a minute.';
};

export const createApp = (provider: KaryaOAuthProvider) => {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use(
    mcpAuthRouter({
      provider,
      issuerUrl: PUBLIC_URL,
      resourceServerUrl: MCP_URL,
      resourceName: 'KaryaOS',
      clientRegistrationOptions: { clientSecretExpirySeconds: 0 },
    }),
  );

  const loginForm = express.urlencoded({ extended: false, limit: '20kb' });

  const startOver = (res: Response) =>
    renderMessage(res, 'Sign-in expired', 'This sign-in page is too old. Go back to the app and connect again.');

  const finish = (res: Response, request: LoginRequest, session: LoginAnswer, retry: () => void) => {
    if (session.user?.mustChangePassword) {
      renderMessage(res, 'Choose your password first', 'Sign in to KaryaOS in the browser, set your own password, then connect again.', 403);
      return;
    }
    if (!session.accessToken || !session.refreshToken) return retry();
    res.redirect(302, provider.redirectWithCode(request, session));
  };

  app.post('/login', loginForm, async (req: Request, res: Response) => {
    const request = provider.readLoginRequest(field(req.body, 'request'));
    if (!request) return startOver(res);
    const client = await provider.clientsStore.getClient(request.c);
    if (!client) return startOver(res);
    const email = field(req.body, 'email').trim();
    const view = { request: field(req.body, 'request'), clientName: client.client_name, redirectUri: request.u, allowWrites: config.allowWrites, email };
    try {
      const answer = await authCall<LoginAnswer | CodeChallenge>('/auth/login', { email, password: field(req.body, 'password') }, req.ip);
      if ('codeRequired' in answer) {
        renderCode(res, { request: view.request, challenge: answer.challenge, emailHint: answer.emailHint, clientName: client.client_name, redirectUri: request.u });
        return;
      }
      finish(res, request, answer, () => renderLogin(res, { ...view, error: 'KaryaOS did not sign you in. Try again.' }));
    } catch (err) {
      renderLogin(res, { ...view, error: loginError(err) });
    }
  });

  app.post('/login/code', loginForm, async (req: Request, res: Response) => {
    const request = provider.readLoginRequest(field(req.body, 'request'));
    if (!request) return startOver(res);
    const client = await provider.clientsStore.getClient(request.c);
    if (!client) return startOver(res);
    const view = { request: field(req.body, 'request'), challenge: field(req.body, 'challenge'), clientName: client.client_name, redirectUri: request.u };
    try {
      const answer = await authCall<LoginAnswer>('/auth/login/verify', { challenge: view.challenge, code: field(req.body, 'code').trim() }, req.ip);
      finish(res, request, answer, () => renderCode(res, { ...view, error: 'KaryaOS did not sign you in. Try again.' }));
    } catch (err) {
      renderCode(res, { ...view, error: err instanceof KaryaApiError && err.status === 401 ? 'That code is wrong or expired.' : loginError(err) });
    }
  });

  const bearer = requireBearerAuth({ verifier: provider, resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(MCP_URL) });

  app.post('/mcp', bearer, express.json({ limit: '1mb' }), async (req: Request, res: Response) => {
    const token = req.auth?.token;
    if (!token) {
      rpcError(res, 401, 'Sign in first.');
      return;
    }
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await withToken(token, () => transport.handleRequest(req, res, req.body));
    } catch {
      if (!res.headersSent) rpcError(res, 500, 'The request could not be handled.');
    }
  });

  app.all('/mcp', (_req, res) => {
    res.set('Allow', 'POST');
    rpcError(res, 405, 'Use POST.');
  });

  app.use((_req, res) => {
    res.status(404).json({ message: 'Not found' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: unknown }).status;
    if (res.headersSent) return;
    if (status === 413) rpcError(res, 413, 'Request too large.');
    else if (typeof status === 'number' && status >= 400 && status < 500) rpcError(res, status, 'Bad request.');
    else rpcError(res, 500, 'Something went wrong.');
  });

  return app;
};
