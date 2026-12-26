import type { AnswerMode } from '../../../../api/checklistCreateImport';
import type { SheetColumn } from '../../../../components/importDialog';
import { QUESTION_TYPES, type QuestionTypeEntry } from '../builder/questionTypes';
import { defaultDayWindow } from '../../recurrenceRegistry';

export interface AnswerTypeEntry {
  value: AnswerMode;
  // Exactly the text in the template's Answer dropdown (ANSWER_MODE_TEXT on the server).
  sheetText: string;
  // Phone and picker label. The server reads it too, so it can be typed in the sheet.
  short: string;
  hint: string;
}

export const ANSWER_TYPES: readonly AnswerTypeEntry[] = [
  { value: 'YES_PHOTO_NO_REMARKS', sheetText: 'Yes with photo, No with remarks', short: 'Y/N + proof', hint: 'Photo on Yes, remark on No' },
  { value: 'YES_NO', sheetText: 'Yes/No', short: 'Y/N', hint: 'Yes or No only' },
  { value: 'PASS_PHOTO_FAIL_REMARKS', sheetText: 'Pass with photo, Fail with remarks', short: 'Pass/Fail + proof', hint: 'Photo on Pass, remark on Fail' },
  { value: 'PASS_FAIL', sheetText: 'Pass/Fail', short: 'Pass/Fail', hint: 'Pass or Fail only' },
  { value: 'CHECKBOX', sheetText: 'Tick when done', short: 'Tick', hint: 'One box to tick' },
  { value: 'PHOTO_ONLY', sheetText: 'Photo only', short: 'Photo', hint: 'One photo' },
  { value: 'VIDEO', sheetText: 'Video', short: 'Video', hint: 'One short clip' },
  { value: 'TEXT', sheetText: 'Text answer', short: 'Text', hint: 'A typed answer' },
  { value: 'NUMBER', sheetText: 'Number', short: 'Number', hint: 'A reading or count' },
  { value: 'RATING', sheetText: 'Rating 1 to 5', short: 'Rating', hint: '1 to 5 stars' },
  { value: 'DATE_TIME', sheetText: 'Date & time', short: 'Date', hint: 'Pick a day and time' },
  { value: 'SIGNATURE', sheetText: 'Signature', short: 'Sign', hint: 'Signature on screen' },
  { value: 'MULTIPLE_CHOICE', sheetText: 'Multiple choice', short: 'Choice', hint: 'Pick one, needs Options' },
  { value: 'DROPDOWN', sheetText: 'Dropdown', short: 'Dropdown', hint: 'Pick from a list, needs Options' },
  { value: 'AUDIT', sheetText: 'Team check', short: 'Team check', hint: 'Check people one by one, needs Options' },
];

export const DEFAULT_ANSWER_TYPE = ANSWER_TYPES[0]!;

const BUILDER_TYPE: Record<AnswerMode, string> = {
  YES_PHOTO_NO_REMARKS: 'YES_NO', YES_NO: 'YES_NO', PASS_PHOTO_FAIL_REMARKS: 'PASS_FAIL', PASS_FAIL: 'PASS_FAIL', CHECKBOX: 'CHECKBOX',
  PHOTO_ONLY: 'PHOTO', VIDEO: 'VIDEO_UPLOAD', TEXT: 'TEXT_BOX', NUMBER: 'NUMBER_ENTRY', RATING: 'RATING', DATE_TIME: 'DATE_TIME',
  SIGNATURE: 'SIGNATURE', MULTIPLE_CHOICE: 'MULTIPLE_CHOICE', DROPDOWN: 'DROPDOWN', AUDIT: 'AUDIT',
};

/** The builder's entry for a sheet's answer type, so both show the same icon and colour. */
export const builderTypeOf = (answer: AnswerMode): QuestionTypeEntry => QUESTION_TYPES.find((t) => t.id === BUILDER_TYPE[answer])!;

export const NEEDS_OPTIONS: ReadonlySet<AnswerMode> = new Set(['MULTIPLE_CHOICE', 'DROPDOWN']);

export const NOT_IN_SHEET = 'Location, QR / barcode, Cash tally and Two signatures need setup. Add them in the builder after the import.';

const WEEKLY_DAYS = defaultDayWindow('WEEKLY');
const LONGER_DAYS = defaultDayWindow('MONTHLY');

export const TEMPLATE_COLUMNS: readonly SheetColumn[] = [
  { name: 'Checklist Name', required: true, help: 'Same name = one checklist. Empty = the name above' },
  { name: 'Type', required: true, help: 'Daily, Weekly, Monthly, Quarterly, Yearly, One time. First row is enough' },
  { name: 'Kind', required: false, help: 'Checklist or Audit. In an audit Yes earns 1 mark and No earns 0. Empty = Checklist' },
  { name: 'Question', required: true, help: 'One question per row' },
  { name: 'Answer', required: false, help: 'Question type, see below. Empty = Y/N + proof. Audit = Yes/No with a mark' },
  { name: 'Options', required: false, help: 'Choice and Dropdown: Clean | Dirty. Team check: what to tick, * = critical, e.g. ID card | Name badge*' },
  { name: 'Audit people', required: false, help: 'Team check only. Who is checked: emails or names, split with |' },
  { name: 'Person', required: true, help: 'Email or full name' },
  { name: 'Store', required: true, help: 'Store name' },
  { name: 'Time Slot', required: false, help: 'Daily and one time, e.g. 9:30 AM - 11:30 PM' },
  { name: 'Late until', required: false, help: 'With a Time Slot, e.g. 11:45 PM. Empty = none' },
  { name: 'Due date', required: false, help: 'Not for daily. First due date, day/month/year' },
  { name: 'Shows early (days)', required: false, help: `Weekly and longer. Empty = ${WEEKLY_DAYS.earlyDays} for weekly, ${LONGER_DAYS.earlyDays} for the rest` },
  { name: 'Can finish late (days)', required: false, help: `Weekly and longer. Empty = ${WEEKLY_DAYS.lateDays} for weekly, ${LONGER_DAYS.lateDays} for the rest` },
  { name: 'Stays open until done', required: false, help: 'Weekly and monthly. Yes = no fixed day, open until submitted. The next opens the following Monday or on the 1st' },
];

// Same split as the server: | ; or new lines, else commas.
export const parseOptions = (text: string): string[] => {
  const parts = /[|;\n]/.test(text) ? text.split(/[|;\n]/) : text.split(/,(?![^()]*\))/);
  return [...new Set(parts.map((p) => p.trim()).filter(Boolean))].slice(0, 50);
};
