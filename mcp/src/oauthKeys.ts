import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type OAuthKeys = { sign: Buffer; seal: Buffer };

const SECRET_FILE = 'oauth-secret';

const readSaved = (file: string): Buffer | null => {
  try {
    const saved = readFileSync(file, 'utf8').trim();
    return /^[0-9a-f]{64}$/.test(saved) ? Buffer.from(saved, 'hex') : null;
  } catch {
    return null;
  }
};

// One master secret signs client ids and seals codes and refresh tokens. It comes from MCP_OAUTH_SECRET, or is
// created once in MCP_STATE_DIR (mode 600) so a restart or deploy keeps every connected client working.
const masterSecret = (): Buffer => {
  const fromEnv = process.env.MCP_OAUTH_SECRET?.trim();
  if (fromEnv) {
    if (fromEnv.length < 32) throw new Error('MCP_OAUTH_SECRET must be at least 32 characters.');
    return Buffer.from(fromEnv, 'utf8');
  }
  const dir = process.env.MCP_STATE_DIR?.trim() || join(homedir(), '.karya-mcp');
  const file = join(dir, SECRET_FILE);
  const saved = readSaved(file);
  if (saved) return saved;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  } catch {
    // Another process wrote it first; read theirs below.
  }
  const created = readSaved(file);
  if (!created) throw new Error(`Could not read or create the OAuth secret at ${file}.`);
  return created;
};

const derive = (secret: Buffer, label: string) => Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), `karya-mcp/${label}`, 32));

export const loadOAuthKeys = (secret: Buffer = masterSecret()): OAuthKeys => ({ sign: derive(secret, 'sign'), seal: derive(secret, 'seal') });

const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url');

export const hmac = (keys: OAuthKeys, text: string) => createHmac('sha256', keys.sign).update(text).digest('base64url');

/** Tamper-proof, readable token: base64url(JSON).hmac. Readable on purpose: it only carries non-secret data. */
export const signValue = (keys: OAuthKeys, value: unknown): string => {
  const body = b64(JSON.stringify(value));
  return `${body}.${hmac(keys, body)}`;
};

export const verifyValue = <T>(keys: OAuthKeys, token: string): T | null => {
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(hmac(keys, body));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
};

/** Encrypted token (AES-256-GCM) for anything that carries a KaryaOS token. */
export const sealValue = (keys: OAuthKeys, value: unknown): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys.seal, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return b64(Buffer.concat([iv, cipher.getAuthTag(), data]));
};

export const openValue = <T>(keys: OAuthKeys, token: string): T | null => {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 29) return null;
    const decipher = createDecipheriv('aes-256-gcm', keys.seal, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')) as T;
  } catch {
    return null;
  }
};
