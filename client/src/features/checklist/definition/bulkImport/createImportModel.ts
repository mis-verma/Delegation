import type { AnswerMode, CreateImportGroupPreview, CreateImportGroupPayload, CreateImportPreviewResponse, CreateImportPublishPayload, CreateImportSummary } from '../../../../api/checklistCreateImport';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { emptyItemDraft } from '../itemDraft';
import { firstFilledList, type AuditSetup } from '../builder/auditLists';
import { modelOf } from '../../questionTypes/model';
import { NEEDS_OPTIONS, parseOptions } from './answerTypes';
import { DEFAULT_CUTOFF_TIME, DEFAULT_LATE_UNTIL_TIME, DEFAULT_OPENS_TIME } from '../builder/builderModel';
import { RECURRENCE_LABEL, auditStaysOpen, canStayOpen, defaultDayWindow, staysOpenFor, type DayWindow } from '../../recurrenceRegistry';
import { clockLabel } from '../builder/scheduleSummary';
import { hasScheduleTimeMismatch, isTimedRecurrence, lateWindowProblem } from '../builder/scheduleWindow';

// Pure state for the bulk create import, kept out of the components so it can be tested on its own.


export type ResponseMode = 'SHARED' | 'PER_DEPARTMENT' | 'PER_USER';

export const SUPPORTED_RECURRENCES: readonly ChecklistRecurrence[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'ONE_TIME'];

export type EditableItem = { id: string; label: string; answer: AnswerMode; optionsText: string; conflict: boolean; audit: AuditSetup };

// '' is "not set". A checklist with no opening and no closing time takes the batch times.
export type ScheduleTimes = { opensTime: string; cutoffTime: string; lateUntilTime: string };

// A name in the sheet that only looked like someone, or some store, we have.
export type NameGuess = { kind: 'person' | 'store'; text: string; id: string; name: string };

export type EditableGroup = ScheduleTimes & {
  key: string;
  name: string;
  recurrence: ChecklistRecurrence | '';
  isAudit: boolean;
  excluded: boolean;
  items: EditableItem[];
  personIds: string[];
  storeIds: string[];
  // Names in the sheet that matched nobody or no store.
  notFound: string[];
  guesses: NameGuess[];
  // Another checklist already has this name.
  exists: boolean;
  // Why the last try to create it failed.
  failure: string | null;
  dueDate: string | null;
  earlyDays: number | null;
  lateDays: number | null;
  staysOpen: boolean;
  timeConflict: boolean;
  // Schedule cells that couldn't be read. Setting the field, or leaving it out on purpose, clears them.
  unread: string[];
};

// Which questions a "set type" applies to: all, one checklist's, or a picked set.
export type AnswerScope = { groupKey?: string; itemIds?: ReadonlySet<string> };

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const EMPTY_AUDIT: AuditSetup = emptyItemDraft();

const isRecurrence = (value: ChecklistRecurrence | null): value is ChecklistRecurrence =>
  value !== null && SUPPORTED_RECURRENCES.includes(value);

export const toEditable = (g: CreateImportGroupPreview, found: { guesses?: NameGuess[]; exists?: boolean } = {}): EditableGroup => ({
  key: g.key,
  name: g.checklistName,
  recurrence: isRecurrence(g.recurrence) ? g.recurrence : '',
  isAudit: g.isAudit,
  excluded: false,
  items: g.items.map((i, index) => ({ id: `${g.key}#${index}`, label: i.label, answer: i.answer, optionsText: i.answer === 'AUDIT' ? '' : i.options.join(' | '), conflict: i.conflict, audit: { ...EMPTY_AUDIT, ...i.audit } })),
  personIds: g.personIds,
  storeIds: g.storeIds,
  notFound: [...g.unmatchedPeople, ...g.unmatchedStores],
  guesses: found.guesses ?? [],
  exists: found.exists ?? false,
  failure: null,
  opensTime: g.opensTime ?? '',
  cutoffTime: g.cutoffTime ?? '',
  lateUntilTime: g.lateUntilTime ?? '',
  dueDate: g.dueDate,
  earlyDays: g.earlyDays,
  lateDays: g.lateDays,
  staysOpen: g.staysOpen ?? (g.isAudit && !g.dueDate && auditStaysOpen(g.recurrence ?? '')),
  timeConflict: g.timeConflict,
  unread: g.timeProblems,
});

const guessesIn = (g: CreateImportGroupPreview, { rows, users, stores }: Pick<CreateImportPreviewResponse, 'rows' | 'users' | 'stores'>): NameGuess[] => {
  const own = new Set(g.rowIndexes);
  const guesses = new Map<string, NameGuess>();
  const add = (kind: NameGuess['kind'], text: string, id: string | null, confidence: string, list: readonly { id: string; name: string }[]) => {
    if (!id || confidence !== 'fuzzy') return;
    guesses.set(`${kind}|${text}`, { kind, text, id, name: list.find((x) => x.id === id)?.name ?? text });
  };
  for (const row of rows) {
    if (!own.has(row.rowIndex)) continue;
    add('person', row.raw.personName, row.personId, row.personMatchConfidence, users);
    add('store', row.raw.storeName, row.storeId, row.storeMatchConfidence, stores);
  }
  return [...guesses.values()];
};

export const toEditableGroups = (preview: CreateImportPreviewResponse): EditableGroup[] => {
  const existing = new Set(preview.existingNames);
  return preview.groups.map((g) => toEditable(g, { guesses: guessesIn(g, preview), exists: existing.has(g.checklistName.trim().toLowerCase()) }));
};

// Making it an audit, or changing how often an audit runs, sets the schedule an audit starts out with.
const auditSchedule = (g: EditableGroup, patch: Partial<EditableGroup>): Partial<EditableGroup> => {
  const recurrence = patch.recurrence ?? g.recurrence;
  if (patch.isAudit) return auditStaysOpen(recurrence) ? { staysOpen: true } : {};
  return g.isAudit && patch.recurrence !== undefined ? { staysOpen: auditStaysOpen(recurrence) } : {};
};

// An edit settles what it touches: a new name is no longer the taken one, and a guess goes with the person or store it named.
export const patchGroup = (g: EditableGroup, patch: Partial<EditableGroup>): EditableGroup => {
  const next = { ...g, ...patch, ...auditSchedule(g, patch), failure: null };
  const kept = { person: new Set(next.personIds), store: new Set(next.storeIds) };
  return {
    ...next,
    exists: patch.name === undefined ? next.exists : false,
    guesses: next.guesses.filter((guess) => kept[guess.kind].has(guess.id)),
  };
};

const NAME_MAX = 191;

export const needsMoreOptions = (item: Pick<EditableItem, 'answer' | 'optionsText'>) =>
  NEEDS_OPTIONS.has(item.answer) && parseOptions(item.optionsText).length < 2;

const auditMissing = ({ answer, audit }: EditableItem): string | null => {
  if (answer !== 'AUDIT') return null;
  if (audit.auditUserIds.length === 0) return 'pick who gets checked';
  return firstFilledList(audit) ? null : 'add at least one item to tick';
};

export const isTimed = (g: Pick<EditableGroup, 'recurrence'>) => g.recurrence !== '' && isTimedRecurrence(g.recurrence);

/** The early and late days a checklist gets: what the sheet or the reviewer set, else its recurrence's own. */
export const dayWindowOf = (g: Pick<EditableGroup, 'recurrence' | 'earlyDays' | 'lateDays'>): DayWindow => {
  const fallback = defaultDayWindow(g.recurrence || 'DAILY');
  return { earlyDays: g.earlyDays ?? fallback.earlyDays, lateDays: g.lateDays ?? fallback.lateDays };
};

export const offersStaysOpen = (g: Pick<EditableGroup, 'recurrence'>) => g.recurrence !== '' && canStayOpen(g.recurrence);

export const isOpenUntilDone = (g: Pick<EditableGroup, 'recurrence' | 'staysOpen'>) => g.recurrence !== '' && staysOpenFor(g.recurrence, g.staysOpen);

// Runs on a date: everything except daily, and what has no fixed day.
export const isDated = (g: Pick<EditableGroup, 'recurrence' | 'staysOpen'>) => g.recurrence !== '' && g.recurrence !== 'DAILY' && !isOpenUntilDone(g);

export const hasOwnTimes = (g: Pick<ScheduleTimes, 'opensTime' | 'cutoffTime'>) => !!(g.opensTime || g.cutoffTime);

export const usesBatchTimes = (g: EditableGroup) => isTimed(g) && !hasOwnTimes(g);

const lateProblem = (t: ScheduleTimes) => lateWindowProblem('DAILY', t.opensTime, t.cutoffTime, t.lateUntilTime);

export const timesProblem = (t: ScheduleTimes): string | null =>
  hasScheduleTimeMismatch(t.opensTime, t.cutoffTime) ? "Opening and closing can't be the same time." : lateProblem(t);

// Moving the opening or closing time drops a late window it no longer fits; picking a late time that doesn't fit is reported instead.
export const patchTimes = (times: ScheduleTimes, patch: Partial<ScheduleTimes>): ScheduleTimes => {
  const next = { opensTime: times.opensTime, cutoffTime: times.cutoffTime, lateUntilTime: times.lateUntilTime, ...patch };
  return patch.lateUntilTime === undefined && lateProblem(next) ? { ...next, lateUntilTime: '' } : next;
};

// The times a checklist is created with: its own if it has any, else the batch's.
export const resolveTimes = (g: ScheduleTimes, batch: ScheduleTimes): ScheduleTimes => {
  if (hasOwnTimes(g)) return patchTimes(g, {});
  return patchTimes(batch, g.lateUntilTime && !lateProblem({ ...batch, lateUntilTime: g.lateUntilTime }) ? { lateUntilTime: g.lateUntilTime } : {});
};

const usesOwnBadTimes = (g: EditableGroup) => isTimed(g) && hasOwnTimes(g) && timesProblem(g) !== null;

const GROUP_RULES: readonly { fails: (g: EditableGroup) => boolean; message: (g: EditableGroup) => string }[] = [
  { fails: (g) => !g.name.trim(), message: () => 'Needs a checklist name' },
  { fails: (g) => g.name.trim().length > NAME_MAX, message: () => `Keep the name under ${NAME_MAX + 1} letters` },
  { fails: (g) => !g.recurrence, message: () => 'Pick how often it runs' },
  { fails: (g) => g.unread.length > 0, message: (g) => `Couldn't read ${g.unread.join(', ')}` },
  { fails: (g) => usesOwnBadTimes(g), message: () => 'Check the times' },
  { fails: (g) => g.items.length === 0, message: () => 'Needs at least one question' },
  { fails: (g) => g.items.some((i) => !i.label.trim()), message: () => 'A question is empty' },
  { fails: (g) => g.items.some((i) => i.label.trim().length > NAME_MAX), message: () => `Keep each question under ${NAME_MAX + 1} letters` },
  { fails: (g) => g.items.some(needsMoreOptions), message: (g) => `"${g.items.find(needsMoreOptions)?.label}" needs at least two options` },
  {
    fails: (g) => g.items.some(auditMissing),
    message: (g) => {
      const item = g.items.find(auditMissing)!;
      return `"${item.label}": ${auditMissing(item)}`;
    },
  },
  { fails: (g) => g.storeIds.length === 0, message: () => 'Pick at least one store' },
  { fails: (g) => g.personIds.length === 0, message: () => 'Pick at least one person' },
];

/** What must be fixed before it can be created. */
export const groupProblems = (g: EditableGroup): string[] => GROUP_RULES.filter((r) => r.fails(g)).map((r) => r.message(g));

/** What is worth a look but doesn't stop it. */
export const groupChecks = (g: EditableGroup): string[] => [
  ...(g.failure ? [`Couldn't create it: ${g.failure}`] : []),
  ...(g.exists ? ['You already have a checklist with this name'] : []),
  ...g.guesses.map((guess) => `Sheet says "${guess.text}", matched to ${guess.name}`),
  ...(g.notFound.length ? [`No single match, so left out: ${g.notFound.join(', ')}`] : []),
  ...(g.timeConflict ? ['Its rows give different times or dates. The first one is used'] : []),
  ...(g.items.some((i) => i.conflict) ? ['Rows give a question different answer types. The first one is used'] : []),
];

export const clearChecks = (g: EditableGroup): EditableGroup =>
  ({ ...g, exists: false, guesses: [], notFound: [], timeConflict: false, failure: null, items: g.items.map((i) => (i.conflict ? { ...i, conflict: false } : i)) });

/** The next checklist to fix after `from`, going round to the start. */
export const nextToFix = (groups: readonly EditableGroup[], from: string | null): string | null => {
  const at = groups.findIndex((g) => g.key === from);
  const turned = [...groups.slice(at + 1), ...groups.slice(0, at + 1)];
  return turned.find((g) => !g.excluded && groupProblems(g).length > 0)?.key ?? null;
};

/** The ones that were not created, with the reason, so they can be corrected and sent again. */
export const failedGroups = (sent: readonly EditableGroup[], summary: CreateImportSummary): EditableGroup[] =>
  summary.failed.flatMap((f) => (sent[f.index] ? [{ ...sent[f.index]!, failure: f.message }] : []));

export const timeWindowLabel = (g: ScheduleTimes): string => {
  if (!hasOwnTimes(g)) return 'Time not set';
  const window = `${g.opensTime ? clockLabel(g.opensTime) : 'Start of day'} – ${g.cutoffTime ? clockLabel(g.cutoffTime) : 'end of day'}`;
  return g.lateUntilTime ? `${window}, late till ${clockLabel(g.lateUntilTime)}` : window;
};

const inScope = (g: EditableGroup, item: EditableItem, scope: AnswerScope) =>
  (scope.groupKey === undefined || scope.groupKey === g.key) && (!scope.itemIds || scope.itemIds.has(item.id));

export const setAnswer = (groups: EditableGroup[], answer: AnswerMode, scope: AnswerScope): EditableGroup[] =>
  groups.map((g) => ({
    ...g,
    items: g.items.map((it) => (inScope(g, it, scope) ? { ...it, answer, conflict: false } : it)),
  }));

// Proof is the photo on Yes/Pass and remark on No/Fail. Turning it on or off keeps the question's own type.
const PROOF_PAIRS: readonly (readonly [plain: AnswerMode, proof: AnswerMode])[] = [
  ['YES_NO', 'YES_PHOTO_NO_REMARKS'],
  ['PASS_FAIL', 'PASS_PHOTO_FAIL_REMARKS'],
];
const ADD_PROOF = new Map(PROOF_PAIRS.map(([plain, proof]) => [plain, proof]));
const DROP_PROOF = new Map(PROOF_PAIRS.map(([plain, proof]) => [proof, plain]));

// The type a question becomes, or null when proof does not apply or is already as asked.
export const proofSwap = (answer: AnswerMode, on: boolean): AnswerMode | null =>
  (on ? ADD_PROOF : DROP_PROOF).get(answer) ?? null;

export const countProofChanges = (groups: EditableGroup[], on: boolean, scope: AnswerScope): number =>
  groups.reduce((n, g) => n + g.items.filter((it) => inScope(g, it, scope) && proofSwap(it.answer, on)).length, 0);

export const setProof = (groups: EditableGroup[], on: boolean, scope: AnswerScope): EditableGroup[] =>
  groups.map((g) => ({
    ...g,
    items: g.items.map((it) => {
      const next = inScope(g, it, scope) ? proofSwap(it.answer, on) : null;
      return next ? { ...it, answer: next, conflict: false } : it;
    }),
  }));

const mapItem = (groups: EditableGroup[], key: string, id: string, fn: (item: EditableItem) => EditableItem | null) =>
  groups.map((g) => (g.key !== key ? g : {
    ...g,
    items: g.items.flatMap((i) => (i.id !== id ? [i] : [fn(i)].filter((x): x is EditableItem => x !== null))),
  }));

export const setLabel = (groups: EditableGroup[], key: string, id: string, label: string) =>
  mapItem(groups, key, id, (i) => ({ ...i, label }));

export const setOptions = (groups: EditableGroup[], key: string, id: string, optionsText: string) =>
  mapItem(groups, key, id, (i) => ({ ...i, optionsText }));

export const setAudit = (groups: EditableGroup[], key: string, id: string, patch: Partial<AuditSetup>) =>
  mapItem(groups, key, id, (i) => ({ ...i, audit: { ...i.audit, ...patch } }));

export const removeItem = (groups: EditableGroup[], key: string, id: string) => mapItem(groups, key, id, () => null);

export const toggleIds = (selected: ReadonlySet<string>, ids: readonly string[], on: boolean): ReadonlySet<string> => {
  const next = new Set(selected);
  ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
  return next;
};

const timesPayload = (g: EditableGroup, batch: ScheduleTimes) => {
  if (!isTimed(g)) return {};
  const times = resolveTimes(g, batch);
  return { opensTime: times.opensTime || undefined, cutoffTime: times.cutoffTime || undefined, lateUntilTime: times.lateUntilTime || undefined };
};

export const toGroupPayload = (g: EditableGroup, batch: ScheduleTimes): CreateImportGroupPayload => ({
  name: g.name.trim(),
  recurrence: g.recurrence as ChecklistRecurrence,
  isAudit: g.isAudit || undefined,
  storeIds: g.storeIds,
  assigneeIds: g.personIds,
  items: g.items.map((i) => ({
    label: i.label.trim(),
    answer: i.answer,
    options: NEEDS_OPTIONS.has(i.answer) ? parseOptions(i.optionsText) : undefined,
    ...(i.answer === 'AUDIT' ? { audit: modelOf('AUDIT').payload?.({ ...emptyItemDraft(), ...i.audit }, { storePersonIds: null }) } : {}),
  })),
  ...timesPayload(g, batch),
  ...(isDated(g) ? { dueDate: g.dueDate ?? undefined } : {}),
  ...(isOpenUntilDone(g) ? { staysOpen: true } : isTimed(g) ? {} : { earlyDays: g.earlyDays ?? undefined, lateDays: g.lateDays ?? undefined }),
});

const DUE_DAY_FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const dueDayLabel = (dayKey: string) => DUE_DAY_FMT.format(new Date(`${dayKey}T00:00:00Z`));

// A due date the sheet gave wins; daily checklists, and dated ones with no date, start on the batch start date.
export const usesStartDate = (g: Pick<EditableGroup, 'recurrence' | 'dueDate' | 'staysOpen'>) => !isDated(g) || !g.dueDate;

export const toDayKey = (d: Date | null) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';

// Batch-wide schedule picked after the review, for whatever the sheet left empty.
export type ScheduleState = ScheduleTimes & {
  startDate: string;
  responseMode: ResponseMode;
};

export const DEFAULT_SCHEDULE: ScheduleState = {
  startDate: '',
  opensTime: DEFAULT_OPENS_TIME,
  cutoffTime: DEFAULT_CUTOFF_TIME,
  lateUntilTime: DEFAULT_LATE_UNTIL_TIME,
  responseMode: 'SHARED',
};

export const toPublishPayload = (groups: EditableGroup[], schedule: ScheduleState): CreateImportPublishPayload => ({
  groups: groups.map((g) => toGroupPayload(g, schedule)),
  startDate: schedule.startDate ? new Date(schedule.startDate).toISOString() : undefined,
  responseMode: schedule.responseMode,
});

/** At most this many go in one batch; the server refuses more. */
export const MAX_BATCH = 100;

const namesOf = (ids: readonly string[], list: readonly { id: string; name: string }[]) =>
  ids.map((id) => list.find((x) => x.id === id)?.name).filter((name): name is string => !!name);

/** "Rohru, Solan +2": the first two, then how many more. */
export const shortList = (names: readonly string[]) => (names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', '));

const peopleText = (n: number) => (n === 0 ? 'No one yet' : `${n} ${n === 1 ? 'person' : 'people'}`);

const dayText = (g: EditableGroup, batch?: ScheduleState): string => {
  if (!usesStartDate(g)) return `Due ${dueDayLabel(g.dueDate!)}`;
  if (!batch) return 'Start date set later';
  return batch.startDate ? `Starts ${dueDayLabel(batch.startDate)}` : 'Starts today';
};

const timeText = (g: EditableGroup, batch?: ScheduleState): string => {
  const times = batch ? resolveTimes(g, batch) : g;
  if (hasOwnTimes(times)) return timeWindowLabel(times);
  return batch ? 'Open all day' : 'Time set later';
};

const windowText = (g: EditableGroup): string => {
  if (isOpenUntilDone(g)) return 'open until done';
  const { earlyDays, lateDays } = dayWindowOf(g);
  return `${earlyDays}d early, ${lateDays}d late`;
};

const whenText = (g: EditableGroup, batch?: ScheduleState): string =>
  [g.recurrence !== 'DAILY' && dayText(g, batch), isTimed(g) ? timeText(g, batch) : windowText(g)].filter(Boolean).join(' · ');

/** A checklist in two short lines: how often and when, then where, how much and who. With `batch`, as it will be created. */
export const describeGroup = (g: EditableGroup, stores: readonly { id: string; name: string }[], batch?: ScheduleState) => ({
  when: g.recurrence ? `${RECURRENCE_LABEL[g.recurrence]}${g.isAudit ? ' audit' : ''} · ${whenText(g, batch)}` : 'How often?',
  where: [shortList(namesOf(g.storeIds, stores)) || 'No store yet', plural(g.items.length, 'question'), peopleText(g.personIds.length)].join(' · '),
});
