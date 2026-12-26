import type { ChecklistSibling, SharedSetting } from '../../../../api/checklistDefinitions';
import type { Department } from '../../../../api/departments';
import { formatWeekdays } from '../../../../components/weekdayPicker';
import { matchesTerms, searchTerms } from '../../../../components/dropdown/optionFilter';
import { plural } from '../../checklistDisplay';
import { staysOpenFor } from '../../recurrenceRegistry';
import { departmentLabelBeside } from '../../../departments/departmentOptions';
import { RESPONSE_MODE_LABEL } from '../form/formConstants';
import type { BuilderSnapshot } from './builderModel';
import { canOfferLateWindow, isOvernightWindow, isTimedRecurrence } from './scheduleWindow';
import { clockLabel, windowSentence } from './scheduleSummary';

export interface SettingChange {
  setting: SharedSetting;
  text: string;
}

type Settings = Omit<BuilderSnapshot, 'itemDrafts'>;

interface SettingRule {
  setting: SharedSetting;
  /** The setting plays a part for a checklist like this one. */
  applies: (s: Settings) => boolean;
  value: (s: Settings) => unknown;
  text: (s: Settings) => string;
}

const onExhibitionDates = (s: Settings) => s.recurrence === 'DAILY' && s.exhibitions.length > 0;
const isTimed = (s: Settings) => isTimedRecurrence(s.recurrence) && !onExhibitionDates(s);
const lateUntil = (s: Settings) => (canOfferLateWindow(s.recurrence, s.opensTime, s.cutoffTime) ? s.lateUntilTime : '');
const staysOpen = (s: Settings) => staysOpenFor(s.recurrence, s.staysOpen);
const always = () => true;

const RULES: readonly SettingRule[] = [
  {
    setting: 'times',
    applies: isTimed,
    value: (s) => [s.opensTime, s.cutoffTime, lateUntil(s)],
    text: (s) => [windowSentence(s.opensTime, s.cutoffTime, isOvernightWindow(s.opensTime, s.cutoffTime)), lateUntil(s) && `late until ${clockLabel(lateUntil(s))}`].filter(Boolean).join(', '),
  },
  {
    setting: 'activeWeekdays',
    applies: (s) => s.recurrence === 'DAILY' && !onExhibitionDates(s),
    value: (s) => [...s.activeWeekdays].sort(),
    text: (s) => `Runs ${formatWeekdays(s.activeWeekdays)}`,
  },
  {
    setting: 'dayWindow',
    applies: (s) => !isTimedRecurrence(s.recurrence),
    value: (s) => (staysOpen(s) ? [true] : [s.earlyDays, s.lateDays]),
    text: (s) => (staysOpen(s) ? 'Stays open until done' : `Fill from ${plural(s.earlyDays, 'day')} before to ${plural(s.lateDays, 'day')} after`),
  },
  {
    setting: 'critical',
    applies: (s) => !isTimedRecurrence(s.recurrence) && !staysOpen(s),
    value: (s) => (s.isCritical ? [true, s.headGraceDays] : [false]),
    text: (s) => (s.isCritical ? `Critical, the head gets ${plural(s.headGraceDays, 'extra day')}` : 'Not critical'),
  },
  { setting: 'includeOnLeave', applies: (s) => s.recurrence === 'DAILY', value: (s) => s.includeOnLeave, text: (s) => (s.includeOnLeave ? 'People on leave fill it too' : 'People on leave skip it') },
  { setting: 'responseMode', applies: always, value: (s) => s.responseMode, text: (s) => RESPONSE_MODE_LABEL[s.responseMode] },
  { setting: 'scoringMode', applies: always, value: (s) => s.scoringMode, text: (s) => (s.scoringMode === 'RULE' ? 'A checklist, counted in scores' : 'An audit, kept out of scores') },
  { setting: 'reviewers', applies: always, value: (s) => [...s.reviewerIds].sort(), text: (s) => (s.reviewerIds.length ? plural(s.reviewerIds.length, 'approver') : 'No approvers') },
];

/**
 * What changed that other checklists could take too. Questions, people and stores stay each checklist's own,
 * and a checklist that now repeats differently has nothing in common to share.
 */
export const settingChanges = (before: Settings, after: Settings): SettingChange[] =>
  before.recurrence !== after.recurrence || after.recurrence === 'ONE_TIME'
    ? []
    : RULES
      .filter((rule) => rule.applies(after) && JSON.stringify(rule.value(before)) !== JSON.stringify(rule.value(after)))
      .map((rule) => ({ setting: rule.setting, text: rule.text(after) }));

export interface ShareDepartment {
  id: string;
  name: string;
  checklists: ChecklistSibling[];
}

export interface ShareStore {
  id: string;
  name: string;
  /** Each checklist once, even when several departments fill it. */
  checklistIds: string[];
  departments: ShareDepartment[];
}

const NO_DEPARTMENT = { id: '', name: 'No department yet' };

interface ShareSource {
  siblings: readonly ChecklistSibling[];
  stores: readonly { id: string; name: string }[];
  departments: readonly Department[];
  /** Listed first: where the checklist being edited runs. */
  ownStoreIds: readonly string[];
  query: string;
}

/** Stores, the departments that fill something there, and their checklists. One checklist can sit in several places under one id. */
export const shareTree = ({ siblings, stores, departments, ownStoreIds, query }: ShareSource): ShareStore[] => {
  const departmentById = new Map(departments.map((d) => [d.id, d]));
  const terms = searchTerms(query);
  const own = new Set(ownStoreIds);
  return stores
    .map((store): ShareStore => {
      const here = new Map<string, ShareDepartment>();
      const checklistIds: string[] = [];
      for (const checklist of siblings) {
        if (!checklist.storeIds.includes(store.id)) continue;
        const places = checklist.departmentIds
          .map((id) => departmentById.get(id))
          .filter((d): d is Department => !!d && (!d.storeId || d.storeId === store.id))
          .map((d) => ({ id: d.id, name: departmentLabelBeside(d, store.id) }));
        const shown = (places.length ? places : [NO_DEPARTMENT])
          .filter((place) => matchesTerms(`${checklist.name} ${place.name} ${store.name}`.toLowerCase(), terms));
        if (!shown.length) continue;
        checklistIds.push(checklist.id);
        for (const place of shown) {
          const group = here.get(place.id) ?? { ...place, checklists: [] };
          group.checklists.push(checklist);
          here.set(place.id, group);
        }
      }
      return {
        id: store.id,
        name: store.name,
        checklistIds,
        departments: [...here.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name)),
      };
    })
    .filter((store) => store.checklistIds.length > 0)
    .sort((a, b) => Number(own.has(b.id)) - Number(own.has(a.id)) || a.name.localeCompare(b.name));
};
