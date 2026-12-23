import { describe, expect, it } from 'vitest';
import type { DayCell, HeatmapRow } from '../../api/exceptions';
import { fillByDay, isWaitingToday, summarizeToday, todayGroupOf } from './fillToday';

const TODAY = '2026-12-23';
const cell = (over: Partial<DayCell>): DayCell => ({ date: TODAY, state: 'open', total: 2, missed: 0, done: 0, ...over });
const person = (userId: string, ...cells: DayCell[]): HeatmapRow => ({ userId, name: userId, avatarUrl: null, departmentName: null, cells, due: 0, missed: 0, fillRate: null, missedStreak: 0 });

describe('todayGroupOf', () => {
  it.each([
    [cell({ done: 2 }), 'filled'],
    [cell({ done: 1 }), 'started'],
    [cell({ started: 1 }), 'started'],
    [cell({}), 'notStarted'],
    [cell({ upcoming: 1 }), 'notStarted'],
    [cell({ upcoming: 2 }), 'opensLater'],
    [cell({ missed: 1, done: 1 }), 'missed'],
    [cell({ total: 0 }), null],
  ])('%o is %s', (c, group) => expect(todayGroupOf(c)).toBe(group));
});

describe('summarizeToday', () => {
  it('lists only people who can fill something now', () => {
    const people = [person('done', cell({ done: 2 })), person('later', cell({ upcoming: 2 })), person('half', cell({ started: 1 })), person('none', cell({})), person('off', cell({ total: 0 }))];
    expect(summarizeToday(people, TODAY)).toMatchObject({ people: 4, filled: 1, opensLater: 1, started: 1, notStarted: 1, waitingIds: ['half', 'none'] });
    expect(isWaitingToday(undefined)).toBe(false);
  });
});

describe('fillByDay', () => {
  it('pools everyone, and gives no rate while someone can still fill the day', () => {
    const day = '2026-12-22';
    const rates = fillByDay([person('a', cell({ date: day, state: 'missed', total: 1, missed: 1 }), cell({})), person('b', cell({ date: day, state: 'done', total: 3, done: 3 }), cell({ state: 'done', done: 2 }))]);
    expect(rates.get(day)).toBe(75);
    expect(rates.get(TODAY)).toBeNull();
  });
});
