import { describe, expect, it } from 'vitest';
import { photosMissingOf, photosOwed } from './fillProgress';
import { computeRisk } from '../../../verification/verificationModel';
import type { ChecklistInstanceImage, ChecklistInstanceItem } from '../../../../api/checklistInstances';

const photo = (over: Partial<ChecklistInstanceImage> = {}): ChecklistInstanceImage => ({
  id: `img-${Math.random()}`,
  url: '/uploads/a.jpg',
  mimeType: 'image/jpeg',
  name: 'a.jpg',
  captureMethod: 'LIVE',
  ...over,
} as ChecklistInstanceImage);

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
  requiredImageCount: 1,
  maxImageCount: null,
  requiresLivePhoto: false,
  isCritical: false,
  itemType: 'STANDARD',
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

describe('photosMissingOf', () => {
  it('counts an answered question that still owes its photo', () => {
    const owing = item();
    expect(photosMissingOf([owing])).toEqual({ count: 1, firstId: owing.id });
  });

  it('leaves an unanswered question alone, so a fresh run starts clean', () => {
    expect(photosMissingOf([item({ isDone: false })])).toEqual({ count: 0, firstId: null });
  });

  it('clears once the photo is there', () => {
    expect(photosMissingOf([item({ images: [photo()] })])).toEqual({ count: 0, firstId: null });
  });

  it('still owes when the question wants two and has one', () => {
    const owing = item({ requiredImageCount: 2, images: [photo()] });
    expect(photosMissingOf([owing])).toEqual({ count: 1, firstId: owing.id });
  });

  it('does not accept a gallery photo where a live one is required', () => {
    const owing = item({ requiresLivePhoto: true, images: [photo({ captureMethod: 'GALLERY' })] });
    expect(photosMissingOf([owing])).toEqual({ count: 1, firstId: owing.id });
  });

  it('ignores a question marked not applicable', () => {
    expect(photosMissingOf([item({ isNotApplicable: true, isDone: false })])).toEqual({ count: 0, firstId: null });
  });

  it('ignores a waived question, the same as everywhere else', () => {
    expect(photosMissingOf([item({ waivedAt: '2026-11-25T04:00:00.000Z' })])).toEqual({ count: 0, firstId: null });
  });

  it('ignores a question that asks for no photo at all', () => {
    expect(photosMissingOf([item({ requiredImageCount: 0 })])).toEqual({ count: 0, firstId: null });
  });

  it('points at the first one owing, not the first in the list', () => {
    const fine = item({ images: [photo()] });
    const owing = item();
    const alsoOwing = item();
    expect(photosMissingOf([fine, owing, alsoOwing])).toEqual({ count: 2, firstId: owing.id });
  });

  it('reads an empty run as nothing owing', () => {
    expect(photosMissingOf([])).toEqual({ count: 0, firstId: null });
  });

  it('counts a Yes answer still owing the photo its rule required', () => {
    const owing = item({ itemType: 'YES_NO', requiredImageCount: 0, booleanAnswer: 'YES', yesActions: ['REQUIRE_PHOTO'] });
    expect(photosMissingOf([owing])).toEqual({ count: 1, firstId: owing.id });
  });

  it('clears once that conditional photo is there', () => {
    const settled = item({
      itemType: 'YES_NO',
      requiredImageCount: 0,
      booleanAnswer: 'YES',
      yesActions: ['REQUIRE_PHOTO'],
      images: [photo({ purpose: 'CONDITIONAL_YES' })],
    });
    expect(photosMissingOf([settled])).toEqual({ count: 0, firstId: null });
  });

  it('does not accept a photo taken for the other answer', () => {
    const owing = item({
      itemType: 'YES_NO',
      requiredImageCount: 0,
      booleanAnswer: 'YES',
      yesActions: ['REQUIRE_PHOTO'],
      images: [photo({ purpose: 'CONDITIONAL_NO' })],
    });
    expect(photosMissingOf([owing])).toEqual({ count: 1, firstId: owing.id });
  });

  it('applies a No-only photo rule to a Yes answer too', () => {
    const owing = item({ itemType: 'YES_NO', requiredImageCount: 0, booleanAnswer: 'YES', noActions: ['REQUIRE_PHOTO'] });
    expect(photosMissingOf([owing])).toEqual({ count: 1, firstId: owing.id });
  });

  it('leaves a plain Yes/No with no photo rule alone', () => {
    expect(photosMissingOf([item({ itemType: 'YES_NO', requiredImageCount: 0, booleanAnswer: 'YES' })])).toEqual({ count: 0, firstId: null });
  });
});

describe('computeRisk photo questions', () => {
  const askedOnYes = (images: ChecklistInstanceImage[] = []) =>
    item({ itemType: 'YES_NO', requiredImageCount: 0, booleanAnswer: 'YES', yesActions: ['REQUIRE_PHOTO'], images });

  it('counts a photo asked for on a Yes answer, so the panel never says none was asked', () => {
    const risk = computeRisk({ items: [askedOnYes([photo({ purpose: 'CONDITIONAL_YES' })])] });
    expect({ needed: risk.photosNeeded, have: risk.photosHave, taken: risk.photosTaken }).toEqual({ needed: 1, have: 1, taken: 1 });
  });

  it('shows that Yes photo as missing when it was skipped', () => {
    const risk = computeRisk({ items: [askedOnYes()] });
    expect({ needed: risk.photosNeeded, have: risk.photosHave }).toEqual({ needed: 1, have: 0 });
  });

  it('counts a question with its own photo count once, even with a Yes rule on top', () => {
    const both = item({ itemType: 'YES_NO', requiredImageCount: 1, booleanAnswer: 'YES', yesActions: ['REQUIRE_PHOTO'], images: [photo()] });
    expect(computeRisk({ items: [both] }).photosNeeded).toBe(1);
  });

  it('keeps a run with a skipped Yes photo out of the clean group', () => {
    const risk = computeRisk({ items: [askedOnYes()] });
    expect({ missing: risk.missingPhotos, needsAttention: risk.needsAttention }).toEqual({ missing: 1, needsAttention: true });
  });

  it('treats a rejected Yes photo as missing', () => {
    const risk = computeRisk({ items: [askedOnYes([photo({ purpose: 'CONDITIONAL_YES', reviewStatus: 'REJECTED' })])] });
    expect({ have: risk.photosHave, missing: risk.missingPhotos }).toEqual({ have: 0, missing: 1 });
  });

  it('asks for nothing when no question has a photo rule', () => {
    const risk = computeRisk({ items: [item({ itemType: 'YES_NO', requiredImageCount: 0, booleanAnswer: 'YES' })] });
    expect({ needed: risk.photosNeeded, taken: risk.photosTaken }).toEqual({ needed: 0, taken: 0 });
  });
});

describe('photosOwed', () => {
  const answered = item({ itemType: 'YES_NO', requiredImageCount: 0, booleanAnswer: 'YES', yesActions: ['REQUIRE_PHOTO'], images: [] });

  it('counts a Yes whose photo comes later, until the run is handed in', () => {
    expect(photosOwed({ verificationStatus: 'NOT_SUBMITTED', items: [answered] })).toBe(1);
    expect(photosOwed({ verificationStatus: 'REJECTED', items: [answered] })).toBe(1);
    expect(photosOwed({ verificationStatus: 'PENDING_APPROVAL', items: [answered] })).toBe(0);
  });

  it('owes nothing once the photo for that answer is in', () => {
    const withPhoto = { ...answered, images: [photo({ purpose: 'CONDITIONAL_YES' })] };
    expect(photosOwed({ verificationStatus: 'NOT_SUBMITTED', items: [withPhoto] })).toBe(0);
  });
});
