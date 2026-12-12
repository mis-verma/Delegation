import { randomBytes } from 'node:crypto';
import type { Response } from 'express';
import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import { InvalidClientMetadataError, InvalidGrantError, InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type { AuthorizationParams, OAuthServerProvider } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { OAuthClientInformationFull, OAuthTokenRevocationRequest, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { authCall, KaryaApiError } from './api.js';
import { hmac, openValue, sealValue, signValue, verifyValue, type OAuthKeys } from './oauthKeys.js';
import { renderLogin } from './loginPage.js';

const CLIENT_PREFIX = 'kc_';
const REFRESH_PREFIX = 'kr_';
const MAX_CLIENT_BYTES = 2_000;
const LOGIN_REQUEST_TTL_MS = 15 * 60_000;
const CODE_TTL_MS = 2 * 60_000;

type ClientMetadata = Omit<OAuthClientInformationFull, 'client_id' | 'client_secret' | 'client_id_issued_at' | 'client_secret_expires_at'>;
type SignedClient = { m: ClientMetadata; iat: number; n: string };

/** What the login form carries between pages, signed so redirect_uri and the PKCE challenge can't be swapped. */
export type LoginRequest = { c: string; u: string; p: string; s?: string; e: number };
type CodeGrant = { a: string; r: string; c: string; u: string; p: string; n: string; e: number };
type RefreshGrant = { c: string; r: string };
export type KaryaSession = { accessToken: string; refreshToken: string };

const jwtExpiry = (token: string): number | null => {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: unknown };
    return typeof exp === 'number' ? exp : null;
  } catch {
    return null;
  }
};

export class KaryaOAuthProvider implements OAuthServerProvider {
  private readonly usedCodes = new Map<string, number>();

  constructor(
    private readonly keys: OAuthKeys,
    private readonly allowWrites: boolean,
  ) {}

  private secretFor(clientId: string) {
    return hmac(this.keys, `client-secret:${clientId}`);
  }

  // Clients are not stored anywhere: the client_id is the signed registration itself, and a confidential client's
  // secret is derived from it. Restarts and deploys never forget a client.
  readonly clientsStore: OAuthRegisteredClientsStore = {
    getClient: (clientId) => {
      if (!clientId.startsWith(CLIENT_PREFIX)) return undefined;
      const signed = verifyValue<SignedClient>(this.keys, clientId.slice(CLIENT_PREFIX.length));
      if (!signed) return undefined;
      const isPublic = signed.m.token_endpoint_auth_method === 'none';
      return {
        ...signed.m,
        client_id: clientId,
        client_id_issued_at: signed.iat,
        ...(isPublic ? {} : { client_secret: this.secretFor(clientId), client_secret_expires_at: 0 }),
      };
    },
    registerClient: (client) => {
      const { client_secret: _secret, client_secret_expires_at: _expires, client_id: _id, client_id_issued_at: _issued, ...metadata } =
        client as OAuthClientInformationFull;
      const iat = Math.floor(Date.now() / 1000);
      const body = signValue(this.keys, { m: metadata, iat, n: randomBytes(9).toString('base64url') } satisfies SignedClient);
      if (body.length > MAX_CLIENT_BYTES) throw new InvalidClientMetadataError('Client registration is too large.');
      const clientId = `${CLIENT_PREFIX}${body}`;
      const isPublic = metadata.token_endpoint_auth_method === 'none';
      return {
        ...metadata,
        client_id: clientId,
        client_id_issued_at: iat,
        ...(isPublic ? {} : { client_secret: this.secretFor(clientId), client_secret_expires_at: 0 }),
      };
    },
  };

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
    const request = signValue(this.keys, {
      c: client.client_id,
      u: params.redirectUri,
      p: params.codeChallenge,
      s: params.state,
      e: Date.now() + LOGIN_REQUEST_TTL_MS,
    } satisfies LoginRequest);
    renderLogin(res, { request, clientName: client.client_name, redirectUri: params.redirectUri, allowWrites: this.allowWrites });
  }

  readLoginRequest(token: string): LoginRequest | null {
    const request = verifyValue<LoginRequest>(this.keys, token);
    return request && request.e > Date.now() ? request : null;
  }

  /** The redirect back to the client once KaryaOS signed the person in. */
  redirectWithCode(request: LoginRequest, session: KaryaSession): string {
    const code = sealValue(this.keys, {
      a: session.accessToken,
      r: session.refreshToken,
      c: request.c,
      u: request.u,
      p: request.p,
      n: randomBytes(12).toString('base64url'),
      e: Date.now() + CODE_TTL_MS,
    } satisfies CodeGrant);
    const target = new URL(request.u);
    target.searchParams.set('code', code);
    if (request.s) target.searchParams.set('state', request.s);
    return target.href;
  }

  private openCode(client: OAuthClientInformationFull, code: string): CodeGrant {
    const grant = openValue<CodeGrant>(this.keys, code);
    if (!grant || grant.c !== client.client_id || grant.e <= Date.now()) throw new InvalidGrantError('The sign-in code is invalid or expired. Connect again.');
    return grant;
  }

  async challengeForAuthorizationCode(client: OAuthClientInformationFull, code: string): Promise<string> {
    return this.openCode(client, code).p;
  }

  async exchangeAuthorizationCode(client: OAuthClientInformationFull, code: string, _verifier?: string, redirectUri?: string): Promise<OAuthTokens> {
    const grant = this.openCode(client, code);
    if (redirectUri !== undefined && redirectUri !== grant.u) throw new InvalidGrantError('redirect_uri does not match the sign-in request.');
    const now = Date.now();
    for (const [nonce, expires] of this.usedCodes) if (expires <= now) this.usedCodes.delete(nonce);
    if (this.usedCodes.has(grant.n)) throw new InvalidGrantError('This sign-in code was already used. Connect again.');
    this.usedCodes.set(grant.n, grant.e);
    return this.tokensFor(client, { accessToken: grant.a, refreshToken: grant.r });
  }

  async exchangeRefreshToken(client: OAuthClientInformationFull, refreshToken: string): Promise<OAuthTokens> {
    const karyaRefresh = this.openRefresh(client, refreshToken);
    if (!karyaRefresh) throw new InvalidGrantError('The refresh token is invalid. Connect again.');
    try {
      return this.tokensFor(client, await authCall<KaryaSession>('/auth/refresh', { refreshToken: karyaRefresh }));
    } catch (err) {
      if (err instanceof KaryaApiError && (err.status === 401 || err.status === 403)) throw new InvalidGrantError('KaryaOS ended this sign-in. Connect again.');
      throw err;
    }
  }

  async revokeToken(client: OAuthClientInformationFull, request: OAuthTokenRevocationRequest): Promise<void> {
    const karyaRefresh = this.openRefresh(client, request.token);
    if (karyaRefresh) await authCall('/auth/logout', { refreshToken: karyaRefresh }).catch(() => undefined);
  }

  // The access token is the person's own KaryaOS token, so the API checks it on every call. Here only the expiry is
  // read, so an expired token gets a 401 and the client refreshes instead of seeing tool errors.
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    const expiresAt = jwtExpiry(token);
    if (expiresAt === null) throw new InvalidTokenError('Not a KaryaOS access token.');
    return { token, clientId: 'karyaos', scopes: [], expiresAt };
  }

  private openRefresh(client: OAuthClientInformationFull, token: string): string | null {
    if (!token.startsWith(REFRESH_PREFIX)) return null;
    const grant = openValue<RefreshGrant>(this.keys, token.slice(REFRESH_PREFIX.length));
    return grant && grant.c === client.client_id ? grant.r : null;
  }

  private tokensFor(client: OAuthClientInformationFull, session: KaryaSession): OAuthTokens {
    const expiresAt = jwtExpiry(session.accessToken);
    return {
      access_token: session.accessToken,
      token_type: 'Bearer',
      ...(expiresAt ? { expires_in: Math.max(0, expiresAt - Math.floor(Date.now() / 1000)) } : {}),
      refresh_token: `${REFRESH_PREFIX}${sealValue(this.keys, { c: client.client_id, r: session.refreshToken } satisfies RefreshGrant)}`,
    };
  }
}
