import { describe, expect, it } from 'vitest';
import type { ChecklistAlarm } from '../../../api/checklistInstances';
import { alarmsDue } from './useAlarmTone';

const alarm = (instanceId: string, kind: ChecklistAlarm['kind'], rungAt: string | null = '2026-12-11T05:30:00Z'): ChecklistAlarm => ({
  instanceId,
  title: instanceId,
  kind,
  deadlineAt: '2026-12-11T10:00:00Z',
  closesAt: '2026-12-11T12:00:00Z',
  late: false,
  staysOpen: false,
  asHead: false,
  openItems: 2,
  openQuestions: ['Cash counted', 'Safe locked'],
  snoozeChoices: [],
  snoozedUntil: null,
  rungAt,
});

describe('alarmsDue', () => {
  const closing = alarm('a', 'CLOSING');
  const due = alarm('b', 'DUE');

  it('rings an alarm the first time it shows', () => {
    expect(alarmsDue([closing, due], new Map())).toEqual([closing, due]);
  });

  it('does not ring again for the same server ring, however long it stays up', () => {
    const rang = new Map([['a', closing.rungAt], ['b', due.rungAt]]);
    expect(alarmsDue([closing, due], rang)).toEqual([]);
  });

  it('rings again at the next set time (4 PM) or when a snooze runs out', () => {
    const rang = new Map([['a', closing.rungAt], ['b', due.rungAt]]);
    const at4pm = alarm('a', 'CLOSING', '2026-12-11T10:30:00Z');
    expect(alarmsDue([at4pm, due], rang)).toEqual([at4pm]);
  });
});
