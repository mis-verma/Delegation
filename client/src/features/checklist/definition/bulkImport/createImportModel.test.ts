import { describe, expect, it } from 'vitest';
import type { CreateImportGroupPreview } from '../../../../api/checklistCreateImport';
import {
  DEFAULT_SCHEDULE, countProofChanges, groupChecks, groupProblems, clearChecks, describeGroup, failedGroups, nextToFix, patchGroup, proofSwap, setProof, removeItem, setAnswer, setAudit, setOptions, dayWindowOf, patchTimes, resolveTimes, timesProblem, timeWindowLabel, toEditable, toEditableGroups, toPublishPayload, toggleIds, usesStartDate,
} from './createImportModel';

const preview = (over: Partial<CreateImportGroupPreview> = {}): CreateImportGroupPreview => ({
  key: 'opening::DAILY',
  checklistName: 'Opening',
  recurrence: 'DAILY',
  isAudit: false,
  rowIndexes: [1, 2],
  items: [
    { label: 'Floor clean', answer: 'PASS_FAIL', options: [], conflict: false },
    { label: 'Tray state', answer: 'DROPDOWN', options: ['Good', 'Bad'], conflict: true },
  ],
  personIds: ['u1'],
  unmatchedPeople: [],
  storeIds: ['s1'],
  unmatchedStores: [],
  opensTime: '09:00',
  cutoffTime: '11:00',
  lateUntilTime: null,
  dueDate: null,
  earlyDays: null,
  lateDays: null,
  staysOpen: null,
  timeConflict: false,
  timeProblems: [],
  ...over,
});

describe('bulk create import model', () => {
  it('turns a preview into an editable group with options as text', () => {
    const g = toEditable(preview());
    expect(g.items.map((i) => [i.id, i.optionsText])).toEqual([['opening::DAILY#0', ''], ['opening::DAILY#1', 'Good | Bad']]);
  });

  it('drops a recurrence the popup cannot schedule', () => {
    expect(toEditable(preview({ recurrence: 'TWICE_WEEKLY' })).recurrence).toBe('');
  });

  it('lists every problem in a fixed order', () => {
    const g = toEditable(preview());
    expect(groupProblems(g)).toEqual([]);
    expect(groupProblems({ ...g, name: ' ' })).toEqual(['Needs a checklist name']);
    expect(groupProblems(setOptions([g], g.key, g.items[1]!.id, 'Good')[0]!)).toEqual(['"Tray state" needs at least two options']);
    expect(groupProblems({ ...g, storeIds: [] })).toEqual(['Pick at least one store']);
  });

  it('sets the type for all, one checklist or picked questions and clears conflicts', () => {
    const a = toEditable(preview());
    const b = toEditable(preview({ key: 'closing::DAILY' }));
    const all = setAnswer([a, b], 'YES_NO', {});
    expect(all.flatMap((g) => g.items.map((i) => i.answer))).toEqual(['YES_NO', 'YES_NO', 'YES_NO', 'YES_NO']);
    expect(all[0]!.items[1]!.conflict).toBe(false);
    const one = setAnswer([a, b], 'TEXT', { groupKey: b.key });
    expect(one.map((g) => g.items[0]!.answer)).toEqual(['PASS_FAIL', 'TEXT']);
    const picked = setAnswer([a], 'NUMBER', { itemIds: new Set([a.items[1]!.id]) });
    expect(picked[0]!.items.map((i) => i.answer)).toEqual(['PASS_FAIL', 'NUMBER']);
  });

  it('adds or removes photo + remark on Y/N and Pass/Fail only, keeping the type', () => {
    expect(proofSwap('YES_NO', true)).toBe('YES_PHOTO_NO_REMARKS');
    expect(proofSwap('PASS_PHOTO_FAIL_REMARKS', false)).toBe('PASS_FAIL');
    expect(proofSwap('PASS_FAIL', false)).toBeNull();
    expect(proofSwap('NUMBER', true)).toBeNull();
    const g = toEditable(preview());
    expect(countProofChanges([g], true, {})).toBe(1);
    const on = setProof([g], true, {});
    expect(on[0]!.items.map((i) => i.answer)).toEqual(['PASS_PHOTO_FAIL_REMARKS', 'DROPDOWN']);
    expect(setProof(on, false, { itemIds: new Set([g.items[0]!.id]) })[0]!.items[0]!.answer).toBe('PASS_FAIL');
    expect(countProofChanges(on, true, {})).toBe(0);
  });

  it('removes a question and toggles selection', () => {
    const g = toEditable(preview());
    expect(removeItem([g], g.key, g.items[0]!.id)[0]!.items.map((i) => i.label)).toEqual(['Tray state']);
    const on = toggleIds(new Set(), ['a', 'b'], true);
    expect([...toggleIds(on, ['a'], false)]).toEqual(['b']);
  });

  it('labels the time window', () => {
    expect(timeWindowLabel({ opensTime: '09:00', cutoffTime: '13:30', lateUntilTime: '' })).toBe('9:00 AM – 1:30 PM');
    expect(timeWindowLabel({ opensTime: '', cutoffTime: '', lateUntilTime: '' })).toBe('Time not set');
    expect(timeWindowLabel({ opensTime: '09:30', cutoffTime: '', lateUntilTime: '' })).toBe('9:30 AM – end of day');
  });

  it('builds the publish payload with options only on choice questions', () => {
    const payload = toPublishPayload([toEditable(preview())], { ...DEFAULT_SCHEDULE, responseMode: 'PER_USER' });
    expect(payload.groups[0]!.items).toEqual([
      { label: 'Floor clean', answer: 'PASS_FAIL', options: undefined },
      { label: 'Tray state', answer: 'DROPDOWN', options: ['Good', 'Bad'] },
    ]);
    expect(payload.responseMode).toBe('PER_USER');
    expect(payload.startDate).toBeUndefined();
  });

  it('sends the due date and early and late days only for dated checklists', () => {
    const monthly = toEditable(preview({ key: 'tds::MONTHLY', recurrence: 'MONTHLY', dueDate: '2027-01-07', earlyDays: 5, lateDays: 0 }));
    const daily = toEditable(preview({ dueDate: '2027-01-07', earlyDays: 5 }));
    const payload = toPublishPayload([monthly, daily], DEFAULT_SCHEDULE);
    expect(payload.groups[0]).toMatchObject({ dueDate: '2027-01-07', earlyDays: 5, lateDays: 0 });
    expect(payload.groups[1]!.dueDate).toBeUndefined();
  });

  it('stops on a time it could not read until it is set or left out', () => {
    const g = toEditable(preview({ opensTime: null, cutoffTime: null, timeProblems: ['Time slot "evening"'] }));
    expect(groupProblems(g)).toEqual(['Couldn\'t read Time slot "evening"']);
    expect(groupProblems({ ...g, unread: [] })).toEqual([]);
  });

  it('checks a checklist\'s own times, but not ones it does not use', () => {
    const g = toEditable(preview({ cutoffTime: '09:00' }));
    expect(groupProblems(g)).toEqual(['Check the times']);
    expect(groupProblems({ ...g, recurrence: 'WEEKLY' })).toEqual([]);
  });

  it('gives untouched days the ones of the recurrence', () => {
    const days = (patch: Partial<Parameters<typeof dayWindowOf>[0]>) => dayWindowOf({ recurrence: 'MONTHLY', earlyDays: null, lateDays: null, ...patch });
    expect(days({})).toEqual({ earlyDays: 5, lateDays: 5 });
    expect(days({ recurrence: 'WEEKLY' })).toEqual({ earlyDays: 3, lateDays: 3 });
    expect(days({ lateDays: 0 })).toEqual({ earlyDays: 5, lateDays: 0 });
  });

  it('names people and stores the sheet asked for but nobody matched', () => {
    expect(toEditable(preview({ unmatchedPeople: ['Someone New'], unmatchedStores: ['Nowhere'] })).notFound).toEqual(['Someone New', 'Nowhere']);
  });

  it('drops the late window when closing moves past it, and reports one picked wrong', () => {
    const day = { opensTime: '09:30', cutoffTime: '18:30', lateUntilTime: '21:00' };
    expect(patchTimes(day, { cutoffTime: '23:30' })).toEqual({ opensTime: '09:30', cutoffTime: '23:30', lateUntilTime: '' });
    expect(patchTimes(day, { cutoffTime: '19:00' }).lateUntilTime).toBe('21:00');
    const wrong = patchTimes(day, { lateUntilTime: '17:00' });
    expect(wrong.lateUntilTime).toBe('17:00');
    expect(timesProblem(wrong)).toMatch(/after the closing time/);
    expect(timesProblem({ ...day, cutoffTime: '09:30', lateUntilTime: '' })).toMatch(/same time/);
  });

  it('creates a checklist with its own times untouched, and gives the batch times only to the rest', () => {
    const batch = { opensTime: '10:00', cutoffTime: '18:30', lateUntilTime: '21:00' };
    const none = { opensTime: '', cutoffTime: '', lateUntilTime: '' };
    expect(resolveTimes({ ...none, opensTime: '09:30', cutoffTime: '23:30' }, batch)).toEqual({ opensTime: '09:30', cutoffTime: '23:30', lateUntilTime: '' });
    expect(resolveTimes({ ...none, opensTime: '09:30' }, batch).cutoffTime).toBe('');
    expect(resolveTimes(none, batch)).toEqual(batch);
    expect(resolveTimes({ ...none, lateUntilTime: '20:00' }, batch).lateUntilTime).toBe('20:00');
    expect(resolveTimes(none, none)).toEqual(none);

    const payload = toPublishPayload(
      [toEditable(preview({ opensTime: '09:30', cutoffTime: '23:30' })), toEditable(preview({ opensTime: null, cutoffTime: null })), toEditable(preview({ recurrence: 'WEEKLY' }))],
      { ...DEFAULT_SCHEDULE, ...none },
    );
    expect(payload.groups.map((g) => [g.opensTime, g.cutoffTime, g.lateUntilTime])).toEqual([['09:30', '23:30', undefined], [undefined, undefined, undefined], [undefined, undefined, undefined]]);
  });

  it('keeps the due date of a one-time checklist', () => {
    const once = toEditable(preview({ recurrence: 'ONE_TIME', dueDate: '2027-01-07', earlyDays: 5 }));
    const [group] = toPublishPayload([once], DEFAULT_SCHEDULE).groups;
    expect(group).toMatchObject({ dueDate: '2027-01-07', opensTime: '09:00' });
    expect(group!.earlyDays).toBeUndefined();
    expect(usesStartDate(once)).toBe(false);
  });

  it('uses the batch start date only where the sheet gave no due date', () => {
    expect(usesStartDate({ recurrence: 'MONTHLY', dueDate: '2027-01-18', staysOpen: false })).toBe(false);
    expect(usesStartDate({ recurrence: 'YEARLY', dueDate: null, staysOpen: false })).toBe(true);
    expect(usesStartDate({ recurrence: 'DAILY', dueDate: '2027-01-18', staysOpen: false })).toBe(true);
  });

  it('sends no due date or days for one that stays open, and only weekly and monthly ones can', () => {
    const sheet = { dueDate: '2027-01-07', earlyDays: 5, lateDays: 2, staysOpen: true };
    const [weekly, yearly] = toPublishPayload([toEditable(preview({ ...sheet, recurrence: 'WEEKLY' })), toEditable(preview({ ...sheet, recurrence: 'YEARLY' }))], DEFAULT_SCHEDULE).groups;
    expect(weekly).toMatchObject({ staysOpen: true });
    expect([weekly!.dueDate, weekly!.earlyDays, weekly!.lateDays]).toEqual([undefined, undefined, undefined]);
    expect(yearly).toMatchObject({ dueDate: '2027-01-07', earlyDays: 5 });
    expect(yearly!.staysOpen).toBeUndefined();
    expect(describeGroup(toEditable(preview({ ...sheet, recurrence: 'WEEKLY' })), [], DEFAULT_SCHEDULE).when).toBe('Weekly · Starts today · open until done');
  });

  it('stops a name or question too long for the server to take', () => {
    const g = toEditable(preview());
    const long = 'x'.repeat(192);
    expect(groupProblems({ ...g, name: long, items: [{ ...g.items[0]!, label: long }] })).toHaveLength(2);
    expect(groupProblems({ ...g, items: [{ ...g.items[0]!, label: ' ' }] })).toEqual(['A question is empty']);
  });

  it('points out guessed names and a name already in use, and an edit settles only what it touches', () => {
    const [g] = toEditableGroups({
      groups: [preview({ rowIndexes: [2], items: [] })],
      rows: [1, 2].map((rowIndex) => ({
        rowIndex, raw: { checklistName: 'Opening', recurrenceText: '', question: '', personName: `Ravi ${rowIndex}`, storeName: 'Rohru' },
        answer: 'YES_NO', options: [], recurrence: 'DAILY', personId: 'u1', personMatchConfidence: 'fuzzy', storeId: 's1', storeMatchConfidence: 'exact',
      })),
      existingNames: ['opening'], stores: [{ id: 's1', name: 'Rohru' }], users: [{ id: 'u1', name: 'Ravi Sharma', email: 'r@x.in' }], warnings: [],
    });
    expect(groupChecks(g!)).toEqual(['You already have a checklist with this name', 'Sheet says "Ravi 2", matched to Ravi Sharma']);
    expect(groupChecks(patchGroup(g!, { name: 'Opening 2' }))).toEqual(['Sheet says "Ravi 2", matched to Ravi Sharma']);
    expect(groupChecks(patchGroup(g!, { personIds: ['u2'] }))).toEqual(['You already have a checklist with this name']);
    expect(groupChecks(clearChecks(g!))).toEqual([]);
  });

  it('goes round the checklists that need fixing, skipping ones left out', () => {
    const at = (key: string, over = {}) => ({ ...toEditable(preview({ key })), ...over });
    const groups = [at('a', { storeIds: [] }), at('b'), at('c', { name: '' }), at('d', { name: '', excluded: true })];
    expect(nextToFix(groups, null)).toBe('a');
    expect(nextToFix(groups, 'a')).toBe('c');
    expect(nextToFix(groups, 'c')).toBe('a');
    expect(nextToFix([at('b')], 'b')).toBeNull();
  });

  it('keeps only the checklists that failed, with the reason', () => {
    const sent = ['a', 'b', 'c'].map((key) => toEditable(preview({ key })));
    const failed = failedGroups(sent, { created: 2, failed: [{ index: 1, name: 'Opening', message: 'Store is closed.' }] });
    expect(failed.map((g) => [g.key, g.failure])).toEqual([['b', 'Store is closed.']]);
    expect(groupProblems(failed[0]!)).toEqual([]);
  });

  it('describes a checklist now and as it will be created', () => {
    const stores = [{ id: 's1', name: 'Rohru' }];
    const daily = toEditable(preview({ opensTime: null, cutoffTime: null }));
    expect(describeGroup(daily, stores)).toEqual({ when: 'Daily · Time set later', where: 'Rohru · 2 questions · 1 person' });
    expect(describeGroup(daily, stores, { ...DEFAULT_SCHEDULE, lateUntilTime: '' }).when).toBe('Daily · 9:30 AM – 6:30 PM');
    const monthly = toEditable(preview({ recurrence: 'MONTHLY', dueDate: '2027-01-07' }));
    expect(describeGroup(monthly, stores, DEFAULT_SCHEDULE).when).toBe('Monthly · Due 7 Jan 2027 · 5d early, 5d late');
    expect(describeGroup({ ...monthly, dueDate: null }, stores, DEFAULT_SCHEDULE).when).toBe('Monthly · Starts today · 5d early, 5d late');
  });

  it('asks for the people and items a team check is missing, then sends its setup', () => {
    const audit = { accessories: ['ID card', 'Tie'], criticalAccessories: ['Tie'], auditUserIds: [] };
    const g = toEditable(preview({ items: [{ label: 'Uniform', answer: 'AUDIT', options: ['ID card', 'Tie*'], conflict: false, audit }] }));
    const { id } = g.items[0]!;
    expect(groupProblems(g)).toEqual(['"Uniform": pick who gets checked']);
    const [empty] = setAudit([g], g.key, id, { auditUserIds: ['u1'], accessories: [] });
    expect(groupProblems(empty!)).toEqual(['"Uniform": add at least one item to tick']);
    const [ready] = setAudit([g], g.key, id, { auditUserIds: ['u1'], accessoryPoints: { Tie: 5 } });
    expect(groupProblems(ready!)).toEqual([]);
    expect(toPublishPayload([ready!], DEFAULT_SCHEDULE).groups[0]!.items[0]).toMatchObject({
      answer: 'AUDIT',
      audit: { auditUserIds: ['u1'], accessories: ['ID card', 'Tie'], criticalAccessories: ['Tie'], accessoryPoints: { Tie: 5 } },
    });
    expect(toPublishPayload(setAnswer([ready!], 'YES_NO', {}), DEFAULT_SCHEDULE).groups[0]!.items[0]).not.toHaveProperty('audit');
  });

  it('keeps a monthly audit open until done, and a weekly one on its day', () => {
    const audit = (over: Partial<CreateImportGroupPreview>) => toEditable(preview({ isAudit: true, ...over }));
    expect(audit({ recurrence: 'MONTHLY' }).staysOpen).toBe(true);
    expect(audit({ recurrence: 'WEEKLY' }).staysOpen).toBe(false);
    // What the sheet says wins.
    expect(audit({ recurrence: 'MONTHLY', staysOpen: false }).staysOpen).toBe(false);
    expect(audit({ recurrence: 'MONTHLY', dueDate: '2027-01-10' }).staysOpen).toBe(false);
    expect(toEditable(preview({ recurrence: 'MONTHLY' })).staysOpen).toBe(false);
  });

  it('sets the audit schedule when the kind or how often changes', () => {
    const monthly = toEditable(preview({ recurrence: 'MONTHLY' }));
    const audit = patchGroup(monthly, { isAudit: true });
    expect(audit).toMatchObject({ isAudit: true, staysOpen: true });
    expect(patchGroup(audit, { recurrence: 'WEEKLY' }).staysOpen).toBe(false);
    expect(patchGroup(audit, { staysOpen: false }).staysOpen).toBe(false);
    expect(patchGroup(monthly, { recurrence: 'WEEKLY', staysOpen: true }).staysOpen).toBe(true);
    expect(describeGroup(audit, []).when).toBe('Monthly audit · Start date set later · open until done');
    expect(toPublishPayload([audit, monthly], DEFAULT_SCHEDULE).groups.map((g) => g.isAudit)).toEqual([true, undefined]);
  });
});
