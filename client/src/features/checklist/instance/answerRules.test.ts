import { describe, expect, it } from 'vitest';
import { actionsForAnswer } from './answerRules';

describe('actionsForAnswer', () => {
  it('gives each answer its own rules', () => {
    const item = { yesActions: ['REQUIRE_PHOTO' as const], noActions: ['ASK_REASON' as const] };
    expect(actionsForAnswer(item, 'YES')).toEqual(['REQUIRE_PHOTO']);
    expect(actionsForAnswer(item, 'NO')).toEqual(['ASK_REASON']);
  });

  it('asks for a photo on Yes when only No has the photo rule', () => {
    const item = { yesActions: ['ASK_REASON' as const], noActions: ['REQUIRE_PHOTO' as const] };
    expect(actionsForAnswer(item, 'YES')).toEqual(['ASK_REASON', 'REQUIRE_PHOTO']);
  });

  it('asks for nothing when there are no rules', () => {
    expect(actionsForAnswer({ yesActions: [], noActions: [] }, 'YES')).toEqual([]);
  });
});
