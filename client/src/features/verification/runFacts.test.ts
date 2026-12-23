import { describe, expect, it } from 'vitest';
import { issueLabel, scoreOf, waitedFor } from './runFacts';

const NO_ISSUES = { criticalFailed: 0, badAnswers: 0, missingPhotos: 0, reusedPhotos: 0, oldPhotos: 0, weakPhotos: 0, sentBackTimes: 0 };

describe('issueLabel', () => {
  it('names the most serious issue and counts the other kinds', () => {
    expect(issueLabel({ ...NO_ISSUES, badAnswers: 2, reusedPhotos: 1 })).toBe('2 bad answers +1');
    expect(issueLabel({ ...NO_ISSUES, reusedPhotos: 1 })).toBe('1 reused photo');
  });

  it('says nothing for a clean checklist', () => {
    expect(issueLabel(NO_ISSUES)).toBeNull();
  });
});

describe('scoreOf and waitedFor', () => {
  it('uses compliance, falling back to completion', () => {
    expect(scoreOf({ compliance: 85, completion: 100 })).toBe(85);
    expect(scoreOf({ compliance: null, completion: 90 })).toBe(90);
  });

  it('writes waiting time in short form', () => {
    const now = 100 * 86_400_000;
    expect(waitedFor(now - 18 * 3_600_000, now)).toBe('18h');
    expect(waitedFor(now - 2 * 86_400_000, now)).toBe('2d');
    expect(waitedFor(now - 10_000, now)).toBe('now');
  });
});
