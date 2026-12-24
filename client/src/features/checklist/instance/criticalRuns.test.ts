import { describe, expect, it } from 'vitest';
import type { HeadCriticalRun } from '../../../api/checklistInstances';
import { byHeadUrgency, criticalStatus } from './criticalRuns';

const NOW = Date.parse('2026-12-24T06:00:00Z');

const run = (id: string, over: Partial<HeadCriticalRun> = {}): HeadCriticalRun => ({
  id, title: id, recurrence: 'MONTHLY', storeName: 'Rohru', assigneeNames: ['Asha'], dueOn: '2026-12-28T00:00:00.000Z',
  sentBack: false, canComplete: false, headClosesAt: '2027-01-02T18:30:00.000Z', totalItems: 4, doneItems: 1, ...over,
});

describe('critical checklists of a head', () => {
  it('puts what can be completed now first, soonest closing on top', () => {
    const runs = [
      run('later', { dueOn: '2026-12-30T00:00:00.000Z' }),
      run('soon'),
      run('missed-long', { canComplete: true, headClosesAt: '2026-12-28T18:30:00.000Z' }),
      run('missed-short', { canComplete: true, headClosesAt: '2026-12-25T18:30:00.000Z' }),
    ];
    expect([...runs].sort(byHeadUrgency).map((r) => r.id)).toEqual(['missed-short', 'missed-long', 'soon', 'later']);
  });

  it('says how long is left, or when it is due', () => {
    expect(criticalStatus(run('a', { canComplete: true, headClosesAt: '2026-12-28T18:30:00.000Z' }), NOW)).toEqual({ label: 'Missed, 4 days left', urgent: true });
    expect(criticalStatus(run('b', { canComplete: true, sentBack: true }), NOW)).toEqual({ label: 'Sent back', urgent: true });
    expect(criticalStatus(run('c'), NOW)).toEqual({ label: 'Due 28 Dec', urgent: false });
  });
});
