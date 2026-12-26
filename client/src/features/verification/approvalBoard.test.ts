import { describe, expect, it } from 'vitest';
import type { ApprovalBoardEntry } from '../../api/checklistInstances';
import { boardCards, countsAfter, nextRange, rangeFrom, responsesPath } from './approvalBoard';

const entry = (name: string, pending: number, storeName = 'Rohru'): ApprovalBoardEntry => ({
  definitionId: name, storeId: storeName, name, storeName, latestDay: '2026-12-26T00:00:00.000Z', total: 30, pending, approved: 30 - pending, sentBack: 0,
});

const ENTRIES = [entry('Shutter closing', 0), entry('Cash tally', 1), entry('Shutter opening', 4), entry('Audit', 0, 'Shimla')];

describe('boardCards', () => {
  it('puts what still waits first and the rest by name', () => {
    expect(boardCards(ENTRIES, '', null).map((e) => e.name)).toEqual(['Shutter opening', 'Cash tally', 'Audit', 'Shutter closing']);
  });

  it('finds a checklist by its name or its store', () => {
    expect(boardCards(ENTRIES, ' shutter ', null).map((e) => e.name)).toEqual(['Shutter opening', 'Shutter closing']);
    expect(boardCards(ENTRIES, 'shimla', null).map((e) => e.name)).toEqual(['Audit']);
    expect(boardCards(ENTRIES, '', 'Shimla').map((e) => e.name)).toEqual(['Audit']);
  });
});

describe('countsAfter', () => {
  it('takes a head\'s approval out of pending, but leaves it for the PC to approve', () => {
    expect(countsAfter({ total: 6, pending: 3, approved: 2, sentBack: 1 }, ['with_pc'])).toEqual({ total: 6, pending: 2, approved: 2, sentBack: 1 });
  });

  it('moves each decision out of pending into its new status', () => {
    expect(countsAfter({ total: 6, pending: 3, approved: 2, sentBack: 1 }, ['approved', 'sent_back'])).toEqual({ total: 6, pending: 1, approved: 3, sentBack: 2 });
  });
});

describe('the range', () => {
  it('starts at 30 days, grows a step at a time and ignores anything else in the address', () => {
    expect([rangeFrom(null), rangeFrom('90'), rangeFrom('7')]).toEqual([30, 90, 30]);
    expect([nextRange(30), nextRange(90), nextRange(365)]).toEqual([90, 365, undefined]);
  });

  it('carries over to the responses only when it was changed', () => {
    const card = { definitionId: 'd1', storeId: 's1' };
    expect(responsesPath(card, 30)).toBe('/checklists/approvals/d1?store=s1');
    expect(responsesPath(card, 90)).toBe('/checklists/approvals/d1?store=s1&days=90');
  });
});
