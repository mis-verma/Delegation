import { BUSINESS_WORDS, HINDI_MARKERS, SHOP_WORDS } from './knownWords';

/** What the checker found, before anything is left out. Offsets count the same way as a typing box's selection. */
export interface RawIssue {
  start: number;
  end: number;
  kind: string;
  message: string;
  /** What to put in place of the marked text; empty to take it out. */
  fixes: string[];
}

export interface WritingIssue {
  start: number;
  end: number;
  type: 'spelling' | 'grammar';
  /** The marked text as typed. */
  text: string;
  /** Why it is marked, for grammar. A misspelt word needs no reason. */
  reason: string | null;
  fixes: string[];
}

const SPELLING = new Set(['Spelling', 'Typo']);
// Tone, length and layout advice is left out: a short remark is fine as it is.
const GRAMMAR = new Set(['Agreement', 'BoundaryError', 'Eggcorn', 'Grammar', 'Malapropism', 'Miscellaneous', 'Redundancy', 'Repetition', 'Usage', 'WordChoice', 'WordOrder']);
const MAX_FIXES = 3;

/** Letters to change to get from one word to the other; two swapped neighbours count as one. */
export const editDistance = (a: string, b: string): number => {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const swap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2][j - 2] + 1 : Infinity;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]), swap);
    }
  }
  return rows[a.length][b.length];
};

/** The sentence or line an offset sits in. */
const sentenceAt = (text: string, start: number, end: number) => {
  const before = text.slice(0, start);
  const from = Math.max(0, ...[...before.matchAll(/[.!?]\s|\n/g)].map((m) => m.index + m[0].length));
  const next = text.slice(end).search(/[.!?](\s|$)|\n/);
  return { from, sentence: text.slice(from, next === -1 ? text.length : end + next) };
};

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z']+/g) ?? [];

/** Hindi typed in English letters, such as "kal dukan band rahegi". None of it is checked. */
const isHindi = (sentence: string) => wordsOf(sentence).some((w) => HINDI_MARKERS.has(w));

const spellingFixes = (word: string, fixes: readonly string[]) => {
  const lower = word.toLowerCase();
  // A word with nothing close to it is a name or a word from another language, not a slip of the finger.
  const allowed = word.length <= 4 ? 1 : 2;
  const far = word.length >= 8 ? 3 : allowed;
  // In a jewellery shop "earings" is earrings, not earnings.
  const shop = SHOP_WORDS.filter((w) => editDistance(lower, w) <= far).sort((a, b) => editDistance(lower, a) - editDistance(lower, b));
  const close = fixes
    .map((fix) => ({ fix, distance: editDistance(lower, fix.toLowerCase()) }))
    .filter((f) => f.distance <= allowed)
    .sort((a, b) => a.distance - b.distance)
    .map((f) => f.fix);
  return [...shop.slice(0, 1), ...close];
};

export const ignoreKey = (issue: Pick<WritingIssue, 'type' | 'text'>) => `${issue.type}:${issue.text.toLowerCase()}`;

/** Keeps the real mistakes: no names, no Hindi, no shop words, nothing the person already called correct. */
export const pickIssues = (text: string, raw: readonly RawIssue[], names: ReadonlySet<string>, ignored: ReadonlySet<string>): WritingIssue[] => {
  const picked: WritingIssue[] = [];
  let lastEnd = 0;
  for (const found of [...raw].sort((a, b) => a.start - b.start)) {
    const word = text.slice(found.start, found.end);
    const lower = word.toLowerCase();
    const pronoun = found.kind === 'Capitalization' && /^i('|$)/.test(word);
    const spelling = SPELLING.has(found.kind);
    if (found.start < lastEnd || !word.trim() || !(spelling || pronoun || GRAMMAR.has(found.kind))) continue;
    if (BUSINESS_WORDS.has(lower) || names.has(lower)) continue;

    const { from, sentence } = sentenceAt(text, found.start, found.end);
    if (isHindi(sentence)) continue;

    let fixes = found.fixes;
    if (spelling) {
      const startsSentence = text.slice(from, found.start).trim() === '';
      const named = /^[A-Z]/.test(word) && !startsSentence;
      if (named || /\d/.test(word) || (word.length > 1 && word === word.toUpperCase())) continue;
      fixes = spellingFixes(word, fixes);
    }
    fixes = [...new Set(fixes)].slice(0, MAX_FIXES);
    if (fixes.length === 0) continue;

    const issue: WritingIssue = {
      start: found.start,
      end: found.end,
      type: spelling ? 'spelling' : 'grammar',
      text: word,
      reason: spelling ? null : found.message.replaceAll('`', '"'),
      fixes,
    };
    if (ignored.has(ignoreKey(issue))) continue;
    picked.push(issue);
    lastEnd = found.end;
  }
  return picked;
};

/** Moves the marks along with an edit, so they stay under their words until the next check. A mark the edit touches goes. */
export const shiftIssues = (issues: readonly WritingIssue[], before: string, after: string): WritingIssue[] => {
  const shortest = Math.min(before.length, after.length);
  let head = 0;
  while (head < shortest && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < shortest - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  const changedTo = before.length - tail;
  const by = after.length - before.length;
  return issues.flatMap((issue) => {
    if (issue.end < head) return [issue];
    if (issue.start > changedTo) return [{ ...issue, start: issue.start + by, end: issue.end + by }];
    return [];
  });
};
