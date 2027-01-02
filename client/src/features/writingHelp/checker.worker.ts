import { Dialect, LocalLinter, SuggestionKind, createBinaryModuleFromUrl } from 'harper.js';
import type { RawIssue } from './issues';

export type CheckerRequest = { type: 'start'; url: string } | { type: 'check'; id: number; text: string };
export type CheckerReply = { type: 'ready' } | { type: 'failed' } | { type: 'checked'; id: number; issues: RawIssue[] };

let linter: LocalLinter | undefined;

const reply = (message: CheckerReply) => postMessage(message);

/** The build ships the checker packed, so it stays small to download whatever the web server is set to compress. */
const unpack = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`The writing checker did not load (${response.status})`);
  const stream = url.endsWith('.bin') ? response.body.pipeThrough(new DecompressionStream('gzip')) : response.body;
  const wasm = await new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }).blob();
  return URL.createObjectURL(wasm);
};

const start = async (url: string) => {
  const unpacked = await unpack(url);
  const next = new LocalLinter({ binary: createBinaryModuleFromUrl(unpacked, 'slim'), dialect: Dialect.Indian });
  await next.setup();
  // It offers "ma chin" for "machin" in place of "machine". Real run-together words, such as "alot", have rules of their own.
  await next.setLintConfig({ ...(await next.getLintConfig()), SplitWords: false });
  URL.revokeObjectURL(unpacked);
  linter = next;
};

const check = async (text: string): Promise<RawIssue[]> => {
  const lints = (await linter?.lint(text, { language: 'plaintext' })) ?? [];
  return lints.map((lint) => {
    const span = lint.span();
    const problem = lint.get_problem_text();
    const issue = {
      start: span.start,
      end: span.end,
      kind: lint.lint_kind(),
      message: lint.message(),
      fixes: lint.suggestions().map((s) => {
        if (s.kind() === SuggestionKind.Remove) return '';
        return s.kind() === SuggestionKind.InsertAfter ? `${problem}${s.get_replacement_text()}` : s.get_replacement_text();
      }),
    };
    lint.free();
    return issue;
  });
};

onmessage = async ({ data }: MessageEvent<CheckerRequest>) => {
  if (data.type === 'start') {
    await start(data.url).then(() => reply({ type: 'ready' }), () => reply({ type: 'failed' }));
    return;
  }
  reply({ type: 'checked', id: data.id, issues: await check(data.text).catch(() => []) });
};
