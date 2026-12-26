import { describe, expect, it } from 'vitest';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { noRunReason, scheduleFacts } from './definitionSchedule';

const NOW = Date.parse('2026-12-23T06:00:00Z');

const definition = (patch: Partial<ChecklistDefinition>): ChecklistDefinition => ({
  id: 'd1', name: 'Opening', description: null, storeIds: ['s1'], recurrence: 'DAILY', startDate: '2026-12-01T00:00:00.000Z',
  opensTime: null, cutoffTime: null, lateUntilTime: null, isActive: true, assigneeIds: ['u1'], reviewerIds: [], assigneeRoles: [],
  icon: 'CLIPBOARD' as ChecklistDefinition['icon'], activeWeekdays: null, occurrenceDays: null, responseMode: 'SHARED', departmentNames: [],
  version: 1, createdBy: 'u0', createdAt: '2026-12-01T00:00:00.000Z', items: [], completionRate: null, currentRate: null, qualityRate: null, issueRate: null,
  ...patch,
});

const reason = (patch: Partial<ChecklistDefinition>) => noRunReason(definition(patch), NOW);
const facts = (patch: Partial<ChecklistDefinition>) => Object.fromEntries(scheduleFacts(definition(patch)).map((f) => [f.label, f.value]));

describe('noRunReason', () => {
  it("uses the checklist's own early days, not a fixed number", () => {
    const yearly = { recurrence: 'YEARLY', startDate: '2027-01-01T00:00:00.000Z' } as const;
    expect(reason({ ...yearly, earlyDays: 5 })).toMatch(/^It starts on 1 Jan.*Staff see each run 5 days before its due date/);
    expect(reason({ ...yearly, earlyDays: 1 })).toContain('1 day before');
    expect(reason({ ...yearly, earlyDays: 0 })).toContain('Staff see each run on its due date.');
  });

  it('never promises a run today for a weekly or longer checklist', () => {
    expect(reason({ recurrence: 'MONTHLY', earlyDays: 5 })).toBe('Staff see each run 5 days before its due date and can fill it from then.');
  });

  it('says one with no fixed day runs this week or month', () => {
    expect(reason({ recurrence: 'WEEKLY', staysOpen: true })).toBe("This week's run shows within the hour.");
    expect(reason({ recurrence: 'MONTHLY', staysOpen: true, startDate: '2027-01-05T00:00:00.000Z' })).toMatch(/^It starts on 5 Jan \d+\.$/);
  });

  it('says why a daily checklist is quiet', () => {
    expect(reason({})).toMatch(/within the hour/);
    expect(reason({ activeWeekdays: [1, 2] })).toMatch(/^Wednesday is off/);
    expect(reason({ endDate: '2026-12-22T00:00:00.000Z' })).toMatch(/^It ended on 22 Dec/);
    expect(reason({ endDate: '2026-12-23T00:00:00.000Z' })).toMatch(/within the hour/);
    expect(reason({ exhibitionRanges: [{ start: '2026-12-26', end: '2026-12-28' }] as ChecklistDefinition['exhibitionRanges'] })).toMatch(/^No exhibition is on today/);
    expect(reason({ recurrence: 'ONE_TIME', startDate: '2026-12-25T00:00:00.000Z' })).toMatch(/^It is due on 25 Dec/);
  });

  it('asks for people before anything about dates', () => {
    expect(reason({ assigneeIds: [], startDate: '2027-01-01T00:00:00.000Z' })).toMatch(/^Nobody is added yet/);
    expect(reason({ assigneeIds: [], isActive: false })).toMatch(/draft/);
    expect(reason({ isActive: false })).toMatch(/paused/);
  });
});

describe('scheduleFacts', () => {
  it('shows no early, late or critical days for one that stays open', () => {
    const shown = facts({ recurrence: 'MONTHLY', staysOpen: true, earlyDays: 5, lateDays: 5, isCritical: true });
    expect(shown).toMatchObject({ Due: 'Any day of the month', 'Stays open': 'Until it is submitted' });
    expect(shown).not.toHaveProperty('Shows early');
    expect(shown).not.toHaveProperty('Critical');
  });

  it('shows the times of a daily checklist', () => {
    expect(facts({ opensTime: '09:30', cutoffTime: '23:30' })).toMatchObject({ Opens: '9:30 AM', Closes: '11:30 PM' });
    expect(facts({ cutoffTime: '18:30', lateUntilTime: '21:00' })).toMatchObject({ Closes: '6:30 PM', 'Late until': '9:00 PM' });
    expect(facts({})).toMatchObject({ Open: 'All day' });
  });

  it('shows days, not times, for a yearly one', () => {
    const yearly = facts({ recurrence: 'YEARLY', earlyDays: 5, lateDays: 1, opensTime: '09:30' });
    expect(yearly).toMatchObject({ Repeats: 'Yearly', 'Shows early': '5 days', 'Can finish late': '1 day' });
    expect(yearly).not.toHaveProperty('Opens');
  });

  it('leaves times out for an exhibition checklist and calls a one-time date its due date', () => {
    expect(facts({ opensTime: '09:30', exhibitionRanges: [{ start: '2026-12-26', end: '2026-12-28' }] as ChecklistDefinition['exhibitionRanges'] })).not.toHaveProperty('Opens');
    expect(facts({ recurrence: 'ONE_TIME' })).toHaveProperty('Due');
  });
});
