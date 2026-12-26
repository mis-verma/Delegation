import type { ExhibitionDraft } from './exhibitionRange';
import { DEFAULT_HEAD_GRACE_DAYS } from './dueWindow';
import { defaultDayWindow } from '../../recurrenceRegistry';
import { Type, CalendarClock, ListChecks, ShieldCheck, Users, ClipboardCheck } from 'lucide-react';
import { draftPayload, draftProblem } from '../../questionTypes/model';
import type { ItemDraft } from '../itemDraft';
import { normalizeItemOrder } from '../itemSections';
import type {
  ChecklistExhibitionReset, ChecklistRecurrence, ChecklistScoringMode, ChecklistIcon, ChecklistResponseMode,
  ChecklistDefinitionItem, CreateChecklistDefinitionItemPayload,
} from '../../../../api/checklistDefinitions';

export const toItemDraft = (item: ChecklistDefinitionItem): ItemDraft => ({
  key: item.id,
  floor: item.floor ?? null,
  section: item.section,
  sectionOwnerId: item.sectionOwnerId ?? null,
  label: item.label,
  requiredImageCount: String(item.requiredImageCount),
  maxImageCount: item.maxImageCount != null ? String(item.maxImageCount) : '',
  requiresLivePhoto: item.requiresLivePhoto,
  referenceImageUrl: item.referenceImageUrl ?? '',
  isCritical: item.isCritical ?? false,
  allowNotApplicable: item.allowNotApplicable ?? true,
  itemType: item.itemType,
  auditUserIds: item.auditUserIds,
  accessories: item.accessories,
  accessoriesFemale: item.accessoriesFemale,
  accessoriesMale: item.accessoriesMale,
  accessoriesByType: item.accessoriesByType ?? {},
  criticalAccessories: item.criticalAccessories ?? [],
  accessoryPoints: item.accessoryPoints ?? {},
  auditPhotoOnlyOnMiss: item.auditPhotoOnlyOnMiss ?? false,
  numberEntryUnit: item.numberEntryUnit ?? '',
  numberEntryMin: item.numberEntryMin != null ? String(item.numberEntryMin) : '',
  numberEntryMax: item.numberEntryMax != null ? String(item.numberEntryMax) : '',
  ratingScale: item.ratingScale != null ? String(item.ratingScale) : '5',
  options: item.options,
  gpsTargetLat: item.gpsTargetLat != null ? String(item.gpsTargetLat) : '',
  gpsTargetLng: item.gpsTargetLng != null ? String(item.gpsTargetLng) : '',
  gpsRadiusMeters: item.gpsRadiusMeters != null ? String(item.gpsRadiusMeters) : '',
  qrExpectedValue: item.qrExpectedValue ?? '',
  cashExpectedAmount: item.cashExpectedAmount != null ? String(item.cashExpectedAmount) : '',
  acceptableAnswers: item.acceptableAnswers ?? [],
  acceptableMin: item.acceptableMin != null ? String(item.acceptableMin) : '',
  acceptableMax: item.acceptableMax != null ? String(item.acceptableMax) : '',
  yesActions: item.yesActions ?? [],
  noActions: item.noActions ?? [],
});

export const copiedChecklistName = (name: string) => `${name.slice(0, 191 - ' (copy)'.length).trimEnd()} (copy)`;

const sanitizeText = (text: string) =>
  Array.from(text.trim())
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 || code === 9 || code === 10 || code === 13;
    })
    .join('');

export const buildItemPayloads = (
  itemDrafts: ItemDraft[],
  sections: string[],
  storePersonIds: ReadonlySet<string> | null,
): CreateChecklistDefinitionItemPayload[] =>
  normalizeItemOrder(itemDrafts, sections)
    .filter(d => d.label.trim())
    .map(d => ({
      id: d.key,
      label: sanitizeText(d.label),
      floor: d.floor ? sanitizeText(d.floor) : undefined,
      section: d.section ? sanitizeText(d.section) : undefined,
      sectionOwnerId: d.sectionOwnerId || undefined,
      requiredImageCount: Number(d.requiredImageCount) || 0,
      maxImageCount: d.maxImageCount ? Number(d.maxImageCount) : undefined,
      requiresLivePhoto: d.requiresLivePhoto,
      referenceImageUrl: d.referenceImageUrl || null,
      isCritical: d.isCritical,
      allowNotApplicable: d.allowNotApplicable,
      itemType: d.itemType,
      ...draftPayload(d, { storePersonIds }),
    }));

export const firstItemProblem = (
  itemDrafts: ItemDraft[],
  storePersonIds: ReadonlySet<string> | null,
): { key: string | null; message: string } | null => {
  if (itemDrafts.length === 0) return { key: null, message: 'Add at least one question to continue.' };
  for (let i = 0; i < itemDrafts.length; i++) {
    const d = itemDrafts[i];
    const problem = d.label.trim() ? draftProblem(d, { storePersonIds }) : 'Type the question staff will see.';
    if (problem) return { key: d.key, message: `Question ${i + 1}: ${problem}` };
  }
  return null;
};

export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
export const DEFAULT_WORKING_WEEKDAYS = [1, 2, 3, 4, 5, 6];

/** Each step keeps one colour for its round icon: in the step row, on its cards and on the Review step. */
export const STEPS = [
  { key: 'basics', label: 'Basics', icon: Type, tone: 'bg-vivid-sky' },
  { key: 'schedule', label: 'Schedule', icon: CalendarClock, tone: 'bg-status-approve' },
  { key: 'items', label: 'Questions', icon: ListChecks, tone: 'bg-status-verify' },
  { key: 'reviewers', label: 'Approval', icon: ShieldCheck, tone: 'bg-late' },
  { key: 'assign', label: 'People', icon: Users, tone: 'bg-priority-critical' },
  { key: 'review', label: 'Review', icon: ClipboardCheck, tone: 'bg-success-strong' },
] as const;

export type StepKey = typeof STEPS[number]['key'];

export const STEP_BLOCK_REASON: Record<number, string> = {
  0: 'Give the checklist a name to continue.',
};

export type BuilderSnapshot = {
  name: string; description: string; icon: ChecklistIcon; storeIds: string[]; recurrence: ChecklistRecurrence;
  scoringMode: ChecklistScoringMode;
  startDate: string; opensTime: string; cutoffTime: string; lateUntilTime: string; activeWeekdays: number[]; occurrenceDays: number[]; endDate: string; exhibitions: ExhibitionDraft[]; exhibitionReset: ChecklistExhibitionReset; earlyDays: number; lateDays: number; staysOpen: boolean; isCritical: boolean; headGraceDays: number; includeOnLeave: boolean; responseMode: ChecklistResponseMode;
  assigneeIds: string[]; reviewerIds: string[]; itemDrafts: ItemDraft[]; sections: string[];
};
export const snapshotKey = (f: BuilderSnapshot) => JSON.stringify(f);

export const DEFAULT_OPENS_TIME = '09:30';
export const DEFAULT_CUTOFF_TIME = '18:30';
export const DEFAULT_LATE_UNTIL_TIME = '21:00';

export const BLANK_SNAPSHOT: BuilderSnapshot = {
  name: '', description: '', icon: 'store', storeIds: [], recurrence: 'DAILY', scoringMode: 'RULE', startDate: '',
  opensTime: DEFAULT_OPENS_TIME, cutoffTime: DEFAULT_CUTOFF_TIME, lateUntilTime: DEFAULT_LATE_UNTIL_TIME, activeWeekdays: DEFAULT_WORKING_WEEKDAYS, occurrenceDays: [], endDate: '', exhibitions: [], exhibitionReset: 'EXHIBITION', ...defaultDayWindow('DAILY'), staysOpen: false, isCritical: false, headGraceDays: DEFAULT_HEAD_GRACE_DAYS, includeOnLeave: false, responseMode: 'SHARED',
  assigneeIds: [], reviewerIds: [], itemDrafts: [], sections: [],
};
