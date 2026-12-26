import { draftProblem, hasBooleanRules, modelOf } from '../../questionTypes/model';
import { emptyItemDraft, type ItemDraft } from '../itemDraft';
import { questionTypeOf } from './questionTypes';
import { plural } from '../../checklistDisplay';
import type { ChecklistConditionalAction, ChecklistItemType } from '../../../../api/checklistDefinitions';

type SettingField = Exclude<keyof ItemDraft, 'key' | 'label' | 'floor' | 'section' | 'sectionOwnerId' | 'itemType' | 'referenceImageUrl'>;

interface QuestionSetting {
  fields: readonly SettingField[];
  fits: (from: ItemDraft, to: ItemDraft) => boolean;
  text: (draft: ItemDraft) => string | null;
  patch?: (source: ItemDraft, target: ItemDraft) => Partial<ItemDraft>;
}

export interface SpreadTarget {
  draft: ItemDraft;
  patch: Partial<ItemDraft>;
  /** What the settings about to change say today. */
  now: string[];
}

export interface SpreadPlan {
  texts: string[];
  targets: SpreadTarget[];
}

const BOOLEAN_LABELS: Partial<Record<ChecklistItemType, { yes: string; no: string }>> = {
  YES_NO: { yes: 'Yes', no: 'No' },
  PASS_FAIL: { yes: 'Pass', no: 'Fail' },
};

export const ACTION_WORD: Record<ChecklistConditionalAction, string> = {
  REQUIRE_PHOTO: 'photo',
  ASK_REASON: 'reason',
  CREATE_ISSUE: 'ticket',
  NOTIFY_AREA_MANAGER: 'alert',
};

export const booleanLabelsOf = (draft: Pick<ItemDraft, 'itemType'>) => BOOLEAN_LABELS[draft.itemType] ?? { yes: 'Yes', no: 'No' };

export const needsFollowUpPhoto = (draft: Pick<ItemDraft, 'yesActions' | 'noActions'>) =>
  draft.yesActions.includes('REQUIRE_PHOTO') || draft.noActions.includes('REQUIRE_PHOTO');

/** An audit never asks for a reason, so its questions show without that follow-up. */
export const withoutReasons = (draft: ItemDraft): ItemDraft => {
  const drop = (actions: ChecklistConditionalAction[]) => actions.filter((action) => action !== 'ASK_REASON');
  return { ...draft, yesActions: drop(draft.yesActions), noActions: drop(draft.noActions) };
};

const rulesText = (answer: string, actions: ChecklistConditionalAction[]) =>
  `${answer}: ${actions.map((action) => ACTION_WORD[action]).join(' + ') || 'no follow-up'}`;

const rangeText = (min: string, max: string) =>
  [min && max && `${min} to ${max}`, min && `${min} or more`, max && `up to ${max}`, 'any'].find(Boolean) as string;

const goodAnswerText = (draft: ItemDraft) => {
  const { yes, no } = booleanLabelsOf(draft);
  const good = { YES: yes, NO: no }[draft.acceptableAnswers[0]];
  return good ? `${good} is good` : 'Not scored';
};

const mediaText = (draft: ItemDraft) => {
  const noun = modelOf(draft.itemType).photo?.noun ?? 'photo';
  const count = Number(draft.requiredImageCount) || 0;
  if (count === 0) return `No ${noun}`;
  return draft.maxImageCount ? `${plural(count, noun)}, up to ${draft.maxImageCount}` : plural(count, noun);
};

const hasMedia = (draft: ItemDraft) => needsFollowUpPhoto(draft) || Number(draft.requiredImageCount) > 0;

const anyQuestion = () => true;
const bothBoolean = (from: ItemDraft, to: ItemDraft) => hasBooleanRules(from.itemType) && hasBooleanRules(to.itemType);
const bothChoice = (from: ItemDraft, to: ItemDraft) => modelOf(from.itemType).scoring === 'choice' && modelOf(to.itemType).scoring === 'choice';
const bothMedia = (from: ItemDraft, to: ItemDraft) => !!modelOf(from.itemType).photo && questionTypeOf(from).id === questionTypeOf(to).id;
const bothOf = (...types: ChecklistItemType[]) => (from: ItemDraft, to: ItemDraft) => from.itemType === to.itemType && types.includes(from.itemType);

const goodOptionsPatch = (source: ItemDraft, target: ItemDraft): Partial<ItemDraft> => {
  const kept = source.acceptableAnswers.filter((answer) => target.options.includes(answer));
  return kept.length === 0 && source.acceptableAnswers.length > 0 ? {} : { acceptableAnswers: kept };
};

const optionsPatch = (source: ItemDraft, target: ItemDraft): Partial<ItemDraft> => ({
  options: source.options,
  acceptableAnswers: target.acceptableAnswers.filter((answer) => source.options.includes(answer)),
});

const SETTINGS: readonly QuestionSetting[] = [
  { fields: ['isCritical'], fits: anyQuestion, text: (d) => (d.isCritical ? 'Critical' : 'Not critical') },
  { fields: ['yesActions'], fits: bothBoolean, text: (d) => rulesText(booleanLabelsOf(d).yes, d.yesActions) },
  { fields: ['noActions'], fits: bothBoolean, text: (d) => rulesText(booleanLabelsOf(d).no, d.noActions) },
  { fields: ['requiredImageCount', 'maxImageCount'], fits: bothMedia, text: mediaText },
  {
    fields: ['requiresLivePhoto'],
    fits: (from, to) => bothBoolean(from, to) || bothMedia(from, to),
    text: (d) => (hasMedia(d) ? (d.requiresLivePhoto ? 'Live camera only' : 'Camera or gallery') : null),
  },
  { fields: ['options'], fits: bothChoice, text: (d) => `Options: ${d.options.join(', ') || 'none'}`, patch: optionsPatch },
  { fields: ['acceptableAnswers'], fits: bothBoolean, text: goodAnswerText },
  {
    fields: ['acceptableAnswers'],
    fits: bothChoice,
    text: (d) => (d.acceptableAnswers.length ? `Good: ${d.acceptableAnswers.join(', ')}` : 'Not scored'),
    patch: goodOptionsPatch,
  },
  { fields: ['ratingScale'], fits: bothOf('RATING'), text: (d) => `Out of ${d.ratingScale}` },
  { fields: ['numberEntryUnit'], fits: bothOf('NUMBER_ENTRY', 'CASH_TALLY'), text: (d) => `Unit: ${d.numberEntryUnit.trim() || 'none'}` },
  { fields: ['numberEntryMin', 'numberEntryMax'], fits: bothOf('NUMBER_ENTRY', 'CASH_TALLY'), text: (d) => `Allowed: ${rangeText(d.numberEntryMin, d.numberEntryMax)}` },
  { fields: ['acceptableMin', 'acceptableMax'], fits: bothOf('NUMBER_ENTRY', 'RATING'), text: (d) => `Good: ${rangeText(d.acceptableMin, d.acceptableMax)}` },
  { fields: ['cashExpectedAmount'], fits: bothOf('CASH_TALLY'), text: (d) => `Expected: ${d.cashExpectedAmount || 'not set'}` },
  { fields: ['gpsTargetLat', 'gpsTargetLng', 'gpsRadiusMeters'], fits: bothOf('GPS'), text: (d) => (d.gpsTargetLat ? `Within ${d.gpsRadiusMeters || '?'} m of a set spot` : 'Any location') },
  { fields: ['qrExpectedValue'], fits: bothOf('QR_SCAN'), text: (d) => (d.qrExpectedValue.trim() ? `Code: ${d.qrExpectedValue.trim()}` : 'Any code') },
  { fields: ['auditUserIds'], fits: bothOf('AUDIT'), text: (d) => `People to check: ${d.auditUserIds.length}` },
  {
    fields: ['accessories', 'accessoriesFemale', 'accessoriesMale', 'accessoriesByType', 'criticalAccessories', 'accessoryPoints'],
    fits: bothOf('AUDIT'),
    text: () => 'Uniform lists',
  },
  { fields: ['auditPhotoOnlyOnMiss'], fits: bothOf('AUDIT'), text: (d) => (d.auditPhotoOnlyOnMiss ? 'Photo only when something is missing' : 'Photo for every person') },
  { fields: ['allowNotApplicable'], fits: anyQuestion, text: (d) => (d.allowNotApplicable ? 'N/A allowed' : 'No N/A') },
];

const SETTING_FIELDS: ReadonlySet<string> = new Set(SETTINGS.flatMap((setting) => setting.fields));
const DEFAULTS = emptyItemDraft();

const fingerprint = (value: unknown) => JSON.stringify(Array.isArray(value) ? [...value].sort() : value);
const differs = (a: ItemDraft, b: ItemDraft) => (field: keyof ItemDraft) => fingerprint(a[field]) !== fingerprint(b[field]);
const pick = (draft: ItemDraft, fields: readonly (keyof ItemDraft)[]): Partial<ItemDraft> =>
  Object.fromEntries(fields.map((field) => [field, draft[field]]));

const textsOf = (draft: ItemDraft, settings: readonly QuestionSetting[]) =>
  settings.map((setting) => setting.text(draft)).filter((text): text is string => !!text);

const ownSettings = (draft: ItemDraft) => SETTINGS.filter((setting) => setting.fits(draft, draft));

export const questionFacts = (draft: ItemDraft): string[] =>
  textsOf(draft, ownSettings(draft).filter((setting) => !setting.fields.includes('isCritical') && setting.fields.some(differs(draft, DEFAULTS))));

export const touchesSetting = (patch: Partial<ItemDraft>) => Object.keys(patch).some((field) => SETTING_FIELDS.has(field));

const introducesProblem = (before: ItemDraft, after: ItemDraft) => {
  const ctx = { storePersonIds: null };
  return draftProblem(after, ctx) !== null && draftProblem(before, ctx) === null;
};

const targetOf = (origin: ItemDraft, source: ItemDraft, settings: readonly QuestionSetting[]) => (draft: ItemDraft): SpreadTarget | null => {
  const fitting = settings.filter((setting) => setting.fits(origin, draft));
  const after = fitting.reduce<ItemDraft>((current, setting) => {
    const next = { ...current, ...(setting.patch?.(source, current) ?? pick(source, setting.fields)) };
    return introducesProblem(current, next) ? current : next;
  }, draft);
  const changed = (Object.keys(draft) as (keyof ItemDraft)[]).filter(differs(draft, after));
  if (!changed.length) return null;
  const replaced = fitting.filter((setting) => setting.fields.some((field) => changed.includes(field)));
  return { draft, patch: pick(after, changed), now: textsOf(draft, replaced) };
};

export const planSpread = (origin: ItemDraft, drafts: readonly ItemDraft[]): SpreadPlan | null => {
  const source = drafts.find((draft) => draft.key === origin.key);
  if (!source || source.itemType !== origin.itemType) return null;
  const changed = ownSettings(source).filter((setting) => setting.fields.some(differs(origin, source)));
  const targets = drafts
    .filter((draft) => draft.key !== source.key)
    .map(targetOf(origin, source, changed))
    .filter((target): target is SpreadTarget => target !== null);
  return targets.length ? { texts: textsOf(source, changed), targets } : null;
};

export const patchDrafts = (drafts: ItemDraft[], patches: ReadonlyMap<string, Partial<ItemDraft>>): ItemDraft[] =>
  drafts.map((draft) => {
    const patch = patches.get(draft.key);
    return patch ? { ...draft, ...patch } : draft;
  });

export const undoPatch = ({ draft, patch }: SpreadTarget): Partial<ItemDraft> => pick(draft, Object.keys(patch) as (keyof ItemDraft)[]);
