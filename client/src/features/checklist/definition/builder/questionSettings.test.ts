import { describe, expect, it } from 'vitest';
import { emptyItemDraft, type ItemDraft } from '../itemDraft';
import { patchDrafts, planSpread, questionFacts, touchesSetting, undoPatch } from './questionSettings';

const draft = (key: string, over: Partial<ItemDraft> = {}): ItemDraft => ({ ...emptyItemDraft(), key, label: `Question ${key}`, itemType: 'YES_NO', ...over });

const plan = (origin: ItemDraft, change: Partial<ItemDraft>, others: ItemDraft[]) => planSpread(origin, [{ ...origin, ...change }, ...others]);

const keysOf = (result: ReturnType<typeof planSpread>) => result?.targets.map((target) => target.draft.key) ?? [];

describe('planSpread', () => {
  it('offers Critical to every question type', () => {
    const result = plan(draft('a'), { isCritical: true }, [draft('b'), draft('c', { itemType: 'TEXT_BOX' }), draft('d', { itemType: 'STANDARD' })]);
    expect(keysOf(result)).toEqual(['b', 'c', 'd']);
    expect(result?.texts).toEqual(['Critical']);
  });

  it('offers Yes and No rules to Yes/No and Pass/Fail only', () => {
    const result = plan(draft('a'), { yesActions: ['REQUIRE_PHOTO'], noActions: ['ASK_REASON'] }, [draft('b'), draft('c', { itemType: 'PASS_FAIL' }), draft('d', { itemType: 'RATING' })]);
    expect(keysOf(result)).toEqual(['b', 'c']);
    expect(result?.targets[1].patch).toEqual({ yesActions: ['REQUIRE_PHOTO'], noActions: ['ASK_REASON'] });
    expect(result?.texts).toEqual(['Yes: photo', 'No: reason']);
  });

  it('says what each question has today, only for what would change', () => {
    const others = [draft('b', { noActions: ['CREATE_ISSUE'], allowNotApplicable: false }), draft('c', { isCritical: true })];
    const result = plan(draft('a'), { isCritical: true, noActions: ['ASK_REASON'] }, others);
    expect(result?.targets.map((target) => target.now)).toEqual([['Not critical', 'No: ticket'], ['No: no follow-up']]);
  });

  it('copies only the changed setting and leaves the rest of the question alone', () => {
    const other = draft('b', { noActions: ['CREATE_ISSUE'], allowNotApplicable: false, section: 'Cash' });
    const result = plan(draft('a', { noActions: ['ASK_REASON'] }), { isCritical: true }, [other]);
    expect(result?.targets[0].patch).toEqual({ isCritical: true });
  });

  it('gives each question the changes that fit it when several settings changed', () => {
    const result = plan(draft('a'), { isCritical: true, yesActions: ['REQUIRE_PHOTO'] }, [draft('b'), draft('c', { itemType: 'TEXT_BOX' })]);
    expect(result?.targets.map((target) => target.patch)).toEqual([{ isCritical: true, yesActions: ['REQUIRE_PHOTO'] }, { isCritical: true }]);
  });

  it('skips questions that already match, whatever order the rules were picked in', () => {
    const others = [draft('b', { noActions: ['ASK_REASON', 'REQUIRE_PHOTO'] })];
    expect(plan(draft('a'), { noActions: ['REQUIRE_PHOTO', 'ASK_REASON'] }, others)).toBeNull();
  });

  it('offers nothing once the change is taken back, the type changes or the question is gone', () => {
    const origin = draft('a');
    expect(plan(origin, {}, [draft('b')])).toBeNull();
    expect(plan(origin, { itemType: 'TEXT_BOX', isCritical: true }, [draft('b')])).toBeNull();
    expect(planSpread(origin, [draft('b')])).toBeNull();
  });

  it('keeps photo counts between questions of the same kind', () => {
    const photo = { itemType: 'STANDARD', requiredImageCount: '1' } as const;
    const others = [draft('b', photo), draft('c', { itemType: 'STANDARD' }), draft('d', { itemType: 'VIDEO_UPLOAD', requiredImageCount: '1' })];
    expect(keysOf(plan(draft('a', photo), { requiredImageCount: '3' }, others))).toEqual(['b']);
  });

  it('carries the photo source along when a tick question starts asking for a photo', () => {
    const result = plan(draft('a', { itemType: 'STANDARD' }), { requiredImageCount: '1', requiresLivePhoto: true }, [draft('b', { itemType: 'STANDARD' })]);
    expect(result?.targets[0].patch).toEqual({ requiredImageCount: '1', requiresLivePhoto: true });
  });

  it('marks a good option only where the other question has that option', () => {
    const choice = (key: string, options: string[]) => draft(key, { itemType: 'MULTIPLE_CHOICE', options });
    const result = plan(choice('a', ['Clean', 'Dirty']), { acceptableAnswers: ['Clean'] }, [choice('b', ['Clean', 'Dusty']), choice('c', ['Full', 'Empty'])]);
    expect(keysOf(result)).toEqual(['b']);
  });

  it('drops a good answer that the new options no longer have', () => {
    const origin = draft('a', { itemType: 'DROPDOWN', options: ['Good', 'Bad'] });
    const other = draft('b', { itemType: 'DROPDOWN', options: ['Good', 'Poor'], acceptableAnswers: ['Good', 'Poor'] });
    expect(plan(origin, { options: ['Good', 'Bad', 'Broken'] }, [other])?.targets[0].patch).toEqual({ options: ['Good', 'Bad', 'Broken'], acceptableAnswers: ['Good'] });
  });

  it('leaves out only the setting that would make a question invalid', () => {
    const number = (key: string, over: Partial<ItemDraft>) => draft(key, { itemType: 'NUMBER_ENTRY', ...over });
    const others = [number('b', { numberEntryMin: '1', numberEntryMax: '5' }), number('c', {})];
    expect(keysOf(plan(number('a', {}), { acceptableMin: '10' }, others))).toEqual(['c']);
    expect(plan(number('a', {}), { acceptableMin: '10', isCritical: true }, others)?.targets[0].patch).toEqual({ isCritical: true });
  });
});

describe('applying and undoing', () => {
  it('changes only the picked questions and undo keeps later edits', () => {
    const drafts = [draft('a', { isCritical: true }), draft('b'), draft('c')];
    const result = planSpread(draft('a'), drafts)!;
    const picked = result.targets.filter((target) => target.draft.key === 'b');
    const applied = patchDrafts(drafts, new Map(picked.map((target) => [target.draft.key, target.patch])));
    expect(applied.map((d) => d.isCritical)).toEqual([true, true, false]);
    const edited = applied.map((d) => (d.key === 'b' ? { ...d, label: 'Renamed' } : d));
    const undone = patchDrafts(edited, new Map(picked.map((target) => [target.draft.key, undoPatch(target)])));
    expect(undone[1]).toMatchObject({ isCritical: false, label: 'Renamed' });
  });
});

describe('touchesSetting', () => {
  it('ignores the question text, section and example photo', () => {
    expect(touchesSetting({ label: 'x' })).toBe(false);
    expect(touchesSetting({ section: 'x', referenceImageUrl: '/uploads/a.jpg' })).toBe(false);
    expect(touchesSetting({ isCritical: true })).toBe(true);
  });
});

describe('questionFacts', () => {
  it('lists only settings that differ from a fresh question', () => {
    expect(questionFacts(draft('a'))).toEqual([]);
    expect(questionFacts(draft('a', { itemType: 'PASS_FAIL', noActions: ['CREATE_ISSUE'], acceptableAnswers: ['YES'], allowNotApplicable: false }))).toEqual(['Fail: ticket', 'Pass is good', 'No N/A']);
  });
});
