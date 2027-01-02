import { describe, expect, it } from 'vitest';
import { editDistance, ignoreKey, pickIssues, shiftIssues, type RawIssue } from './issues';

const NONE: ReadonlySet<string> = new Set();

const raw = (text: string, word: string, fixes: string[], kind = 'Spelling'): RawIssue => {
  const start = text.indexOf(word);
  return { start, end: start + word.length, kind, message: 'Use `this`', fixes };
};
const pick = (text: string, found: RawIssue[], names = NONE, ignored = NONE) => pickIssues(text, found, names, ignored);

describe('editDistance', () => {
  it('counts two swapped letters as one change', () => {
    expect(editDistance('recieve', 'receive')).toBe(1);
    expect(editDistance('tijori', 'theory')).toBeGreaterThan(2);
  });
});

describe('pickIssues', () => {
  it('marks a misspelt word, the closest fix first', () => {
    const text = 'please recieve the parcel';
    expect(pick(text, [raw(text, 'recieve', ['relieved', 'receive'])])).toMatchObject([{ type: 'spelling', text: 'recieve', fixes: ['receive', 'relieved'], reason: null }]);
  });

  it('offers the shop word first', () => {
    const text = 'two earings and a neckless';
    expect(pick(text, [raw(text, 'earings', ['earnings', 'earrings']), raw(text, 'neckless', ['reckless'])]).map((i) => i.fixes)).toEqual([['earrings', 'earnings'], ['necklace', 'reckless']]);
  });

  it('marks grammar with its reason', () => {
    const text = 'He have a ring';
    expect(pick(text, [raw(text, 'have', ['has'], 'Agreement')])).toMatchObject([{ type: 'grammar', fixes: ['has'], reason: 'Use "this"' }]);
  });

  it('leaves names, shop words, codes and short forms alone', () => {
    const text = 'Gave it to Meera, pls keep the tijori for HDFC and EMPx12';
    expect(pick(text, [raw(text, 'Meera', ['Meer']), raw(text, 'pls', ['pal']), raw(text, 'tijori', ['theory']), raw(text, 'HDFC', ['HDMC']), raw(text, 'EMPx12', ['EMP'])])).toEqual([]);
  });

  it('knows a person who starts the sentence only from the app', () => {
    const text = 'Lokuba cleaned it';
    const found = [raw(text, 'Lokuba', ['Lokubo'])];
    expect(pick(text, found)).toHaveLength(1);
    expect(pick(text, found, new Set(['lokuba']))).toEqual([]);
  });

  it('skips a Hindi sentence but checks the English one beside it', () => {
    const text = 'Kal dukan band rahegi. Please recieve it';
    expect(pick(text, [raw(text, 'Kal', ['Kl']), raw(text, 'dukan', ['ducan']), raw(text, 'recieve', ['receive'])]).map((i) => i.text)).toEqual(['recieve']);
  });

  it('leaves out advice on style and capital letters, except a small "i"', () => {
    const text = 'gold rate updated, i will check';
    const found = [raw(text, 'gold', ['Gold'], 'Capitalization'), raw(text, 'i', ['I'], 'Capitalization'), raw(text, 'rate updated', ['rate'], 'Style')];
    found[1].start = text.indexOf(' i ') + 1;
    found[1].end = found[1].start + 1;
    expect(pick(text, found).map((i) => i.fixes)).toEqual([['I']]);
  });

  it('does not mark again what the person called correct', () => {
    const text = 'the bangel';
    const [issue] = pick(text, [raw(text, 'bangel', ['bangle'])]);
    expect(pick(text, [raw(text, 'bangel', ['bangle'])], NONE, new Set([ignoreKey(issue)]))).toEqual([]);
  });
});

describe('shiftIssues', () => {
  const before = 'the stcok is not maching';
  const issues = pick(before, [raw(before, 'stcok', ['stock']), raw(before, 'maching', ['matching'])]);

  it('moves marks after an edit and keeps those before it', () => {
    const after = 'the stcok is really not maching';
    expect(shiftIssues(issues, before, after).map((i) => after.slice(i.start, i.end))).toEqual(['stcok', 'maching']);
  });

  it('drops the mark that was edited', () => {
    expect(shiftIssues(issues, before, 'the stock is not maching').map((i) => i.text)).toEqual(['maching']);
  });
});
