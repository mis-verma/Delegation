import { createHash } from 'node:crypto';
import type { Response } from 'express';

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

const STYLE = `
:root{--bg:#f6f7f9;--card:#fff;--text:#15171a;--muted:#5d6470;--line:#d9dde3;--brand:#4f46e5;--brand-text:#fff;--alert:#dc2626;--focus:rgba(79,70,229,.35)}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#171a20;--text:#eef0f3;--muted:#a3aab5;--line:#2b303a;--brand:#818cf8;--brand-text:#0f1115;--alert:#f87171;--focus:rgba(129,140,248,.4)}}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:grid;place-items:center;padding:16px;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:100%;max-width:400px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px;display:grid;gap:16px}
h1{margin:0;font-size:20px;line-height:1.3}
p{margin:0;color:var(--muted);font-size:14px}
.who{display:grid;gap:4px;padding:12px;border-radius:12px;background:color-mix(in srgb,var(--brand) 10%,transparent)}
.who strong{color:var(--text);font-size:14px;overflow-wrap:anywhere}
form{display:grid;gap:12px}
label{display:grid;gap:4px;font-size:14px;font-weight:600}
input{height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--text);font:inherit}
input:hover{border-color:var(--muted)}
input:focus-visible{outline:3px solid var(--focus);border-color:var(--brand)}
button{height:44px;border:0;border-radius:10px;background:var(--brand);color:var(--brand-text);font:inherit;font-weight:600;cursor:pointer}
button:hover{filter:brightness(1.08)}
button:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
button:disabled{opacity:.6;cursor:progress}
.error{padding:10px 12px;border-radius:10px;background:var(--alert);color:#fff;font-size:14px}
.fine{font-size:12px}
`;

const SCRIPT = `document.querySelectorAll('form').forEach(f=>f.addEventListener('submit',()=>{const b=f.querySelector('button');if(b){b.disabled=true;b.textContent='Signing in…'}}))`;
const SCRIPT_HASH = `'sha256-${createHash('sha256').update(SCRIPT).digest('base64')}'`;

type Page = { title: string; body: string; formTarget?: string; status?: number };

const send = (res: Response, page: Page) => {
  const formAction = page.formTarget ? ` ${new URL(page.formTarget).origin}` : '';
  res
    .status(page.status ?? 200)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      // form-action must include the client's origin: browsers check it on the redirect after the form posts.
      'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src ${SCRIPT_HASH}; form-action 'self'${formAction}; frame-ancestors 'none'; base-uri 'none'`,
    })
    .send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
        `<meta name="robots" content="noindex"><title>${escape(page.title)} · KaryaOS</title><style>${STYLE}</style></head>` +
        `<body><main>${page.body}</main>` +
        `<script>${SCRIPT}</script>` +
        `</body></html>`,
    );
};

const errorBox = (error?: string) => (error ? `<div class="error" role="alert">${escape(error)}</div>` : '');

const who = (clientName: string | undefined, redirectUri: string) =>
  `<div class="who"><strong>${escape(clientName || 'An app')}</strong><p>wants to use KaryaOS as you. After you sign in you go back to ${escape(new URL(redirectUri).host)}.</p></div>`;

export type LoginView = { request: string; clientName?: string; redirectUri: string; allowWrites: boolean; email?: string; error?: string };

export const renderLogin = (res: Response, view: LoginView) =>
  send(res, {
    title: 'Connect',
    formTarget: view.redirectUri,
    status: view.error ? 400 : 200,
    body:
      `<h1>Connect to KaryaOS</h1>${who(view.clientName, view.redirectUri)}${errorBox(view.error)}` +
      `<form method="post" action="/login"><input type="hidden" name="request" value="${escape(view.request)}">` +
      `<label>Email<input name="email" type="email" autocomplete="username" required maxlength="191" value="${escape(view.email ?? '')}"${view.email ? '' : ' autofocus'}></label>` +
      `<label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="1024"${view.email ? ' autofocus' : ''}></label>` +
      `<button type="submit">Sign in and allow</button></form>` +
      `<p class="fine">${view.allowWrites ? 'It can read your work and, only after asking you, approve or send back items.' : 'Read only.'} It sees only what your role can see. To stop it, remove it in the app or change your KaryaOS password.</p>`,
  });

export type CodeView = { request: string; challenge: string; emailHint?: string; clientName?: string; redirectUri: string; error?: string };

export const renderCode = (res: Response, view: CodeView) =>
  send(res, {
    title: 'Sign-in code',
    formTarget: view.redirectUri,
    status: view.error ? 400 : 200,
    body:
      `<h1>Enter your sign-in code</h1>${who(view.clientName, view.redirectUri)}` +
      `<p>We emailed a 6-digit code${view.emailHint ? ` to ${escape(view.emailHint)}` : ''}.</p>${errorBox(view.error)}` +
      `<form method="post" action="/login/code"><input type="hidden" name="request" value="${escape(view.request)}">` +
      `<input type="hidden" name="challenge" value="${escape(view.challenge)}">` +
      `<label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></label>` +
      `<button type="submit">Verify and allow</button></form>`,
  });

export const renderMessage = (res: Response, title: string, message: string, status = 400) =>
  send(res, { title, status, body: `<h1>${escape(title)}</h1><p>${escape(message)}</p>` });
