import { config } from './config.js';
import { createApp, MCP_URL, PORT } from './httpApp.js';
import { loadOAuthKeys } from './oauthKeys.js';
import { KaryaOAuthProvider } from './oauthProvider.js';

const HOST = process.env.HOST ?? '127.0.0.1';

createApp(new KaryaOAuthProvider(loadOAuthKeys(), config.allowWrites)).listen(PORT, HOST, () => {
  console.error(`KaryaOS MCP (HTTP): ${MCP_URL.href} (listening on ${HOST}:${PORT}), API ${config.apiUrl}, ${config.allowWrites ? 'writes ON' : 'read-only'}.`);
});
