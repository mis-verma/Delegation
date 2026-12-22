import { describe, expect, it } from 'vitest';
import { ticketScore } from './itemScore';

const due = '2026-11-17T16:00:00.000Z';
const now = Date.parse('2026-11-18T10:00:00.000Z');
const base = { status: 'CLOSED', tatDueAt: due, submittedAt: '2026-11-17T15:00:00.000Z', closedAt: '2026-11-18T09:00:00.000Z' };

describe('ticketScore', () => {
  it('judges the hand-in, not the later approval', () => {
    expect(ticketScore(base, now)).toMatchObject({ completion: 'done', compliance: 'on_time' });
  });

  it('counts a send-back only against the person it came back to', () => {
    expect(ticketScore({ ...base, reopenCount: 1, sameAssigneeReopens: 1 }, now)).toMatchObject({ compliance: 'reopened', reopenCount: 1 });
    expect(ticketScore({ ...base, reopenCount: 1, sameAssigneeReopens: 0 }, now)).toMatchObject({ compliance: 'on_time' });
  });

  it('ignores the old hand-in time once work starts again', () => {
    expect(ticketScore({ ...base, status: 'IN_PROGRESS', closedAt: null }, now)).toMatchObject({ completion: 'not_done', compliance: 'missed', finishedAt: null });
  });
});
