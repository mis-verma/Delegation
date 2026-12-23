import { describe, expect, it } from 'vitest';
import { isPlainAnswer, reviewGroups } from './reviewGroups';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

const item = (id: string, order: number, over: Partial<ChecklistInstanceItem> = {}) => ({
  id, order, itemType: 'YES_NO', isDone: true, isNotApplicable: false, isCritical: false, booleanAnswer: 'YES', acceptableAnswers: ['YES'],
  yesActions: [], noActions: [], images: [], requiredImageCount: 0, requiresLivePhoto: false, sendBackCount: 0, waivedAt: null,
  remarks: null, conditionalReasonValue: null, reviewRemark: null, sendBackNote: null, reviewTicketId: null, ...over,
}) as unknown as ChecklistInstanceItem;

const photo = { id: 'p', purpose: 'GENERAL', captureMethod: 'LIVE' } as ChecklistInstanceItem['images'][number];

describe('isPlainAnswer', () => {
  it('folds a good answer with nothing attached', () => {
    expect(isPlainAnswer(item('a', 1))).toBe(true);
    expect(isPlainAnswer(item('a', 1, { isDone: false, isNotApplicable: true, booleanAnswer: null }))).toBe(true);
  });

  it.each<[string, Partial<ChecklistInstanceItem>]>([
    ['a wrong answer', { booleanAnswer: 'NO' }],
    ['no answer', { isDone: false, booleanAnswer: null }],
    ['a photo', { images: [photo] }],
    ['a missing photo', { requiredImageCount: 1 }],
    ['a note from staff', { remarks: 'One light is weak' }],
    ['a reason', { conditionalReasonValue: 'Shop was closed' }],
    ['an earlier send-back', { sendBackCount: 1 }],
    ['a ticket', { reviewTicketId: 't1' }],
    ['a waived answer', { booleanAnswer: 'NO', waivedAt: '2026-12-01T00:00:00.000Z' }],
    ['a signature', { itemType: 'SIGNATURE' }],
  ])('keeps %s open for the reviewer', (_, over) => {
    expect(isPlainAnswer(item('a', 1, over))).toBe(false);
  });
});

describe('reviewGroups', () => {
  it('puts problems first, then photos, and leaves every question in exactly one group', () => {
    const { toCheck, plain } = reviewGroups([
      item('ok', 4), item('photo', 1, { images: [photo], requiredImageCount: 1 }), item('skipped', 3, { isDone: false, booleanAnswer: null }), item('wrong', 2, { booleanAnswer: 'NO' }),
    ]);
    expect(toCheck.map((i) => i.id)).toEqual(['wrong', 'skipped', 'photo']);
    expect(plain.map((i) => i.id)).toEqual(['ok']);
  });
});
