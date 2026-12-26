import { describe, expect, it } from 'vitest';
import { photoTimeText } from './answerTimes';
import type { ChecklistInstanceImage, ChecklistInstanceItem } from '../../../api/checklistInstances';

const photo = (createdAt: Date, extra: Partial<ChecklistInstanceImage> = {}) =>
  ({ id: createdAt.toISOString(), purpose: 'CONDITIONAL_YES', createdAt: createdAt.toISOString(), qualityFlags: null, reviewStatus: 'NONE', ...extra }) as ChecklistInstanceImage;

const item = (images: ChecklistInstanceImage[], extra: Partial<ChecklistInstanceItem> = {}) =>
  ({ completedAt: new Date(2026, 11, 26, 17, 11).toISOString(), booleanAnswer: 'YES' as const, images, ...extra });

describe('photoTimeText', () => {
  it('says when the photo came and how long after the answer', () => {
    expect(photoTimeText(item([photo(new Date(2026, 11, 26, 17, 40))]))).toBe('Photo 5:40 PM, 29 min later');
    expect(photoTimeText(item([photo(new Date(2026, 11, 26, 19, 16))]))).toBe('Photo 7:16 PM, 2 h 5 min later');
  });

  it('gives the date when the photo came on another day', () => {
    expect(photoTimeText(item([photo(new Date(2026, 11, 28, 17, 11))]))).toMatch(/28 Dec.*5:11 PM, 2 days later$/);
  });

  it('leaves the gap out when the photo came with the answer or before it', () => {
    expect(photoTimeText(item([photo(new Date(2026, 11, 26, 17, 11, 30))]))).toBe('Photo 5:11 PM');
    expect(photoTimeText(item([photo(new Date(2026, 11, 26, 17, 0))]))).toBe('Photo 5:00 PM');
  });

  it('counts from the first of several photos', () => {
    expect(photoTimeText(item([photo(new Date(2026, 11, 26, 18, 0)), photo(new Date(2026, 11, 26, 17, 21))]))).toBe('2 photos, first 5:21 PM, 10 min later');
  });

  it('ignores a photo taken for the other answer, and says nothing without photos', () => {
    expect(photoTimeText(item([photo(new Date(2026, 11, 26, 17, 40), { purpose: 'CONDITIONAL_NO' })]))).toBeNull();
    expect(photoTimeText(item([]))).toBeNull();
  });
});
