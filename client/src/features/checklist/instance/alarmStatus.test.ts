import { describe, expect, it } from 'vitest';
import type { ChecklistAlarm } from '../../../api/checklistInstances';
import { alarmAsk, alarmStatus, timeLeft } from './alarmStatus';

const MIN = 60_000;
const NOW = Date.parse('2026-12-11T10:00:00Z');

const alarm = (over: Partial<ChecklistAlarm>): ChecklistAlarm => ({
  instanceId: 'a',
  title: 'Accounts Head - GST & TDS',
  kind: 'DUE',
  deadlineAt: new Date(NOW + 60 * MIN).toISOString(),
  closesAt: new Date(NOW + 60 * MIN).toISOString(),
  late: false,
  staysOpen: false,
  asHead: false,
  openItems: 2,
  openQuestions: ['GSTR-1 filed', 'TDS paid'],
  snoozeChoices: [],
  snoozedUntil: null,
  rungAt: null,
  ...over,
});

describe('timeLeft', () => {
  it('rounds down and never shows less than a minute', () => {
    expect(timeLeft(10 * 1000)).toBe('1 min');
    expect(timeLeft(59 * MIN + 59_000)).toBe('59 min');
    expect(timeLeft(60 * MIN)).toBe('1 hour');
    expect(timeLeft(47 * 60 * MIN)).toBe('47 hours');
    expect(timeLeft(3 * 24 * 60 * MIN + 5 * MIN)).toBe('3 days');
  });
});

describe('alarmStatus', () => {
  it('names no closing day for a checklist that stays open', () => {
    const open = { staysOpen: true, closesAt: '2999-12-31T00:00:00.000Z' };
    expect(alarmStatus(alarm({ ...open, late: true }), NOW).detail).toBe('It stays open until you submit it. It will count as filled late.');
    expect(alarmStatus(alarm(open), NOW).detail).toBe('Finish it today to stay on time. After today it counts as late.');
  });

  it('counts down a run about to close', () => {
    expect(alarmStatus(alarm({ kind: 'CLOSING', deadlineAt: new Date(NOW + 12 * MIN).toISOString() }), NOW).headline).toBe('Closes in 12 min');
  });

  it('says how long an overdue run can still be finished', () => {
    const status = alarmStatus(alarm({ late: true, closesAt: new Date(NOW + 2 * 24 * 60 * MIN).toISOString() }), NOW);
    expect(status.headline).toBe('Overdue');
    expect(status.detail).toContain('for 2 days');
    expect(status.detail).toContain('filled late');
  });

  it('mentions the late window only when the run has one', () => {
    expect(alarmStatus(alarm({}), NOW).detail).toBe('Finish it today to stay on time.');
    expect(alarmStatus(alarm({ closesAt: new Date(NOW + 3 * 24 * 60 * MIN).toISOString() }), NOW).detail).toContain('counts as late');
  });

  it('tells a head their team missed a critical one and how long they have', () => {
    const missed = alarm({ late: true, asHead: true, closesAt: new Date(NOW + 4 * 24 * 60 * MIN).toISOString() });
    const status = alarmStatus(missed, NOW);
    expect(status.headline).toBe('Missed by your team');
    expect(status.detail).toContain('4 days left');
    expect(alarmAsk(missed)).toContain('critical');
    expect(alarmAsk(alarm({}))).not.toContain('critical');
  });
});
