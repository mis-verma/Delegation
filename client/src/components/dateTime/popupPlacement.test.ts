import { describe, expect, it } from 'vitest';
import { LIST_MAX_HEIGHT, nudgeInto, placePopup } from './popupPlacement';

const field = (top: number) => ({ top, bottom: top + 40 });

describe('placePopup', () => {
  it('opens below at full height when there is room', () => {
    expect(placePopup({ field: field(100), screenHeight: 900, wanted: 900 })).toEqual({ side: 'bottom', maxHeight: LIST_MAX_HEIGHT, slide: 0, spacer: 0 });
  });

  it('gets shorter instead of jumping above', () => {
    expect(placePopup({ field: field(600), screenHeight: 900, wanted: 900 })).toMatchObject({ side: 'bottom', maxHeight: 900 - 12 - 640 - 6 });
  });

  it('opens above only when the screen has no room below', () => {
    expect(placePopup({ field: field(800), screenHeight: 900, wanted: 900 }).side).toBe('top');
  });

  it('keeps a short list below even with little room', () => {
    expect(placePopup({ field: field(740), screenHeight: 900, wanted: 90 }).side).toBe('bottom');
  });

  it('slides the form up so the list ends above the buttons', () => {
    const slide = LIST_MAX_HEIGHT - (700 - 6 - 540 - 6);
    expect(placePopup({ field: field(500), form: { top: 100, bottom: 700, canScroll: 400 }, screenHeight: 900, wanted: 900 }))
      .toEqual({ side: 'bottom', maxHeight: LIST_MAX_HEIGHT, slide, spacer: 0 });
  });

  it('adds only the room the form is missing', () => {
    const slide = LIST_MAX_HEIGHT - (700 - 6 - 540 - 6);
    expect(placePopup({ field: field(500), form: { top: 100, bottom: 700, canScroll: 30 }, screenHeight: 900, wanted: 900 }))
      .toMatchObject({ slide, spacer: slide - 30 });
  });

  it('never slides the field or its label out of the form', () => {
    expect(placePopup({ field: field(160), form: { top: 100, bottom: 400, canScroll: 900 }, screenHeight: 900, wanted: 900 }))
      .toMatchObject({ slide: 20, maxHeight: 400 - 6 - 180 - 6 });
  });

  it('leaves the form alone and uses the screen when the popup is too small for a list', () => {
    expect(placePopup({ field: field(200), form: { top: 150, bottom: 260, canScroll: 0 }, screenHeight: 900, wanted: 900 }))
      .toEqual({ side: 'bottom', maxHeight: LIST_MAX_HEIGHT, slide: 0, spacer: 0 });
  });

  it('keeps a calendar whole: it slides over the buttons before it opens above', () => {
    const calendar = { wanted: 400, least: 400, maxHeight: 576 };
    expect(placePopup({ field: field(300), form: { top: 128, bottom: 522, canScroll: 0 }, screenHeight: 640, ...calendar }))
      .toEqual({ side: 'bottom', maxHeight: 400, slide: 400 - (628 - 340 - 6), spacer: 400 - (628 - 340 - 6) });
  });

  it('opens a calendar above when nothing else holds it', () => {
    expect(placePopup({ field: field(600), screenHeight: 900, wanted: 400, least: 400, maxHeight: 576 })).toMatchObject({ side: 'top', slide: 0 });
  });
});

describe('nudgeInto', () => {
  it('moves a popup only as far as the screen edge asks', () => {
    expect(nudgeInto(100, 300, 1000)).toBe(0);
    expect(nudgeInto(800, 300, 1000)).toBe(-112);
    expect(nudgeInto(-50, 300, 1000)).toBe(62);
  });
});
