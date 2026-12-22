import { describe, expect, it } from 'vitest';
import { formatTatSpan, ticketTatStages } from './tatStages';

const HOUR = 3_600_000;
const at = (h: number) => new Date(Date.UTC(2026, 10, 17, h)).toISOString();
const ms = (h: number) => Date.UTC(2026, 10, 17, h);

const ticket = {
  createdAt: at(8), closedAt: null, status: 'IN_PROGRESS', submittedAt: null, tatDueAt: at(16), awaitingHeadApproval: false,
  claimOpenedAt: at(10), claimedAt: at(11), declinedAt: null, assignmentApprovedAt: at(10), assignmentApprover: { firstName: 'Asha' },
  headClaimedAt: at(9), headClaimer: null, assignee: { id: 'u1', firstName: 'Ravi' },
} as unknown as Parameters<typeof ticketTatStages>[0];

const stage = (over: object, now: number, key: string) => ticketTatStages({ ...ticket, ...over }, now).find((s) => s.key === key);

describe('ticketTatStages', () => {
  it('counts the person and the total while the work is open', () => {
    expect(stage({}, ms(13), 'assign')).toMatchObject({ ms: 2 * HOUR, running: false, note: 'Asha' });
    expect(stage({}, ms(13), 'work')).toMatchObject({ ms: 2 * HOUR, running: true, late: false, note: 'Ravi' });
    expect(stage({}, ms(13), 'total')).toMatchObject({ ms: 5 * HOUR, running: true, note: 'So far' });
  });

  it('stops both clocks at the hand-in, not at the approval', () => {
    const waiting = { status: 'PENDING_APPROVAL', submittedAt: at(14) };
    expect(stage(waiting, ms(20), 'work')).toMatchObject({ ms: 3 * HOUR, running: false, late: false });
    expect(stage(waiting, ms(20), 'total')).toMatchObject({ ms: 6 * HOUR, running: false, note: 'Finished' });
    const closed = { status: 'CLOSED', submittedAt: at(14), closedAt: at(19) };
    expect(stage(closed, ms(20), 'work')).toMatchObject({ ms: 3 * HOUR, late: false });
    expect(stage(closed, ms(20), 'total')).toMatchObject({ ms: 6 * HOUR });
  });

  it('runs again once a ticket is sent back, even though the old hand-in time is kept', () => {
    expect(stage({ status: 'IN_PROGRESS', submittedAt: at(14) }, ms(17), 'work')).toMatchObject({ ms: 6 * HOUR, running: true, late: true });
  });

  it('shows no time until someone claims it', () => {
    expect(stage({ claimedAt: null, status: 'OPEN' }, ms(13), 'work')).toMatchObject({ ms: null, running: false, late: false, note: 'Not claimed' });
  });
});

describe('formatTatSpan', () => {
  it('stays short', () => {
    expect([30_000, 5 * 60_000, 2 * HOUR, 26 * HOUR].map(formatTatSpan)).toEqual(['<1m', '5m', '2h', '1d 2h']);
  });
});
