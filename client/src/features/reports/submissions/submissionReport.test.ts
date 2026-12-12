import { describe, expect, it } from 'vitest';
import { buildReport, itemOutcome, startedAtOf } from './submissionReport';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';

let seq = 0;
const item = (over: Partial<ChecklistInstanceItem> = {}): ChecklistInstanceItem => ({
  id: `item-${(seq += 1)}`,
  label: `Question ${seq}`,
  order: seq,
  floor: null,
  section: null,
  sectionOwnerId: null,
  isDone: true,
  completedAt: null,
  completedBy: null,
  completedByName: null,
  requiredImageCount: 0,
  maxImageCount: null,
  requiresLivePhoto: false,
  isCritical: false,
  itemType: 'YES_NO',
  accessories: [],
  numberEntryUnit: null,
  numberEntryMin: null,
  numberEntryMax: null,
  ratingScale: null,
  numericValue: null,
  options: [],
  booleanAnswer: 'YES',
  textValue: null,
  dateValue: null,
  gpsTargetLat: null,
  gpsTargetLng: null,
  gpsRadiusMeters: null,
  gpsLat: null,
  gpsLng: null,
  gpsAccuracy: null,
  gpsCapturedAt: null,
  signatureLabels: [],
  signatureValue: null,
  secondSignatureValue: null,
  qrExpectedValue: null,
  cashExpectedAmount: null,
  yesActions: [],
  noActions: [],
  acceptableAnswers: null,
  acceptableMin: null,
  acceptableMax: null,
  conditionalReasonValue: null,
  remarks: null,
  isNotApplicable: false,
  reviewRemark: null,
  sendBackNote: null,
  sendBackCount: 0,
  waivedAt: null,
  waivedBy: null,
  waiveReason: null,
  issueId: null,
  instanceId: 'run-1',
  images: [],
  submissions: [],
  ...over,
});

describe('itemOutcome', () => {
  it('marks a right answer compliant and a wrong one not compliant', () => {
    expect(itemOutcome(item({ acceptableAnswers: ['YES'], booleanAnswer: 'YES' }))).toBe('compliant');
    expect(itemOutcome(item({ acceptableAnswers: ['YES'], booleanAnswer: 'NO' }))).toBe('not_compliant');
  });

  it('puts N/A and waived ahead of the answer', () => {
    expect(itemOutcome(item({ isNotApplicable: true, acceptableAnswers: ['YES'], booleanAnswer: 'NO' }))).toBe('na');
    expect(itemOutcome(item({ waivedAt: '2026-12-01T10:00:00.000Z', acceptableAnswers: ['YES'], booleanAnswer: 'NO' }))).toBe('waived');
  });

  it('tells an answer with no rule from an open question', () => {
    expect(itemOutcome(item())).toBe('answered');
    expect(itemOutcome(item({ isDone: false, booleanAnswer: null }))).toBe('open');
  });

  it('counts a sent-back question against compliance', () => {
    expect(itemOutcome(item({ sendBackCount: 1, acceptableAnswers: ['YES'], booleanAnswer: 'YES' }))).toBe('not_compliant');
  });
});

describe('buildReport', () => {
  it('groups questions by floor and section in checklist order', () => {
    const items = [
      item({ order: 3, section: 'Counter', acceptableAnswers: ['YES'], booleanAnswer: 'NO' }),
      item({ order: 1, section: 'Entrance', acceptableAnswers: ['YES'] }),
      item({ order: 2, section: 'Entrance', isNotApplicable: true }),
      item({ order: 4, floor: 'First', section: 'Counter', acceptableAnswers: ['YES'] }),
    ];
    const { total, sections } = buildReport(items);
    expect(sections.map((s) => s.label)).toEqual(['Entrance', 'Counter', 'First › Counter']);
    expect(sections[0]).toMatchObject({ questions: 2, compliant: 1, notApplicable: 1, notCompliant: 0 });
    expect(sections[1]).toMatchObject({ questions: 1, compliant: 0, notCompliant: 1 });
    expect(total).toMatchObject({ questions: 4, answered: 4, compliant: 2, notCompliant: 1, notApplicable: 1 });
    expect(total.scores.compliance).toBe(67);
  });

  it('names unsectioned questions General', () => {
    expect(buildReport([item()]).sections[0].label).toBe('General');
  });
});

describe('startedAtOf', () => {
  it('picks the earliest answer time', () => {
    expect(startedAtOf([{ completedAt: '2026-12-01T10:05:00.000Z' }, { completedAt: null }, { completedAt: '2026-12-01T09:55:00.000Z' }])).toBe('2026-12-01T09:55:00.000Z');
    expect(startedAtOf([{ completedAt: null }])).toBeNull();
  });
});
