import type { ChecklistInstanceItem } from '../../api/checklistInstances';
import { auditItemScore } from './auditScore';
import { ruleVerdict, runScores, type RunScores, type Scorable } from './checklistCompliance';
import { modelOf } from './questionTypes/model';

/** What a question needs to carry marks. Keep the rules in step with marksMaxExpr and marksEarnedExpr on the server. */
export type PointScorable = Scorable & Pick<ChecklistInstanceItem, 'ratingScale' | 'floor' | 'section' | 'sectionOwnerId'>;

export interface PointsTally {
  earned: number;
  max: number;
  pct: number | null;
}

export interface SectionTally extends PointsTally {
  key: string;
  floor: string | null;
  section: string | null;
  sectionOwnerId: string | null;
  scored: number;
  answered: number;
}

export interface FloorTally extends PointsTally {
  floor: string | null;
  sections: SectionTally[];
}

export const pctOf = (earned: number, max: number): number | null =>
  (max > 0 ? Math.round((earned / max) * 1000) / 10 : null);

const hasGoodAnswer = (item: PointScorable): boolean =>
  (modelOf(item.itemType).scoring === 'range'
    ? item.acceptableMin != null || item.acceptableMax != null
    : modelOf(item.itemType).scoring !== null && !!item.acceptableAnswers?.length);

/** The most a question can score: a rating its stars, a team check or a question with a good answer 1, anything else nothing. */
const maxMarks = (item: PointScorable): number => {
  if (item.isNotApplicable || item.waivedAt) return 0;
  if (item.itemType === 'RATING') return Math.max(item.ratingScale ?? 0, 0);
  return item.itemType === 'AUDIT' || hasGoodAnswer(item) ? 1 : 0;
};

const earnedMarks = (item: PointScorable, max: number): number => {
  if (!item.isDone) return 0;
  if (item.itemType === 'RATING') return Math.min(Math.max(item.numericValue ?? 0, 0), max);
  if (item.itemType === 'AUDIT') return auditItemScore(item.submissions) ?? 0;
  return ruleVerdict(item) === 'good' ? max : 0;
};

/** The marks a question scored, by its final answer. Null when it carries none. */
export const itemPoints = (item: PointScorable): PointsTally | null => {
  const max = maxMarks(item);
  if (max === 0) return null;
  const earned = earnedMarks(item, max);
  return { earned, max, pct: pctOf(earned, max) };
};

export const lostMarks = (item: PointScorable): boolean => {
  const points = itemPoints(item);
  return !!points && item.isDone && points.earned < points.max;
};

export type MarkState = 'full' | 'cut' | 'open';

/** Where a question stands in an audit: every mark kept, some cut, or not answered yet. Null when it carries none. */
export const markStateOf = (item: PointScorable): MarkState | null => {
  if (!itemPoints(item)) return null;
  if (!item.isDone) return 'open';
  return lostMarks(item) ? 'cut' : 'full';
};

/** A team check can score part of a mark, so marks show at most one decimal. */
export const marksText = (marks: number): string => String(Math.round(marks * 10) / 10);

export const totalPoints = (items: readonly PointScorable[]): PointsTally =>
  items.reduce<PointsTally>((sum, item) => {
    const points = itemPoints(item);
    if (!points) return sum;
    const earned = sum.earned + points.earned;
    const max = sum.max + points.max;
    return { earned, max, pct: pctOf(earned, max) };
  }, { earned: 0, max: 0, pct: null });

const groupKey = (floor: string | null | undefined, section: string | null | undefined) => `${floor ?? ''}\u0000${section ?? ''}`;

export const sectionPoints = (items: readonly PointScorable[]): SectionTally[] => {
  const byKey = new Map<string, SectionTally>();
  for (const item of items) {
    const points = itemPoints(item);
    if (!points) continue;
    const key = groupKey(item.floor, item.section);
    const group = byKey.get(key) ?? {
      key,
      floor: item.floor ?? null,
      section: item.section ?? null,
      sectionOwnerId: item.sectionOwnerId ?? null,
      earned: 0, max: 0, pct: null, scored: 0, answered: 0,
    };
    group.earned += points.earned;
    group.max += points.max;
    group.scored += 1;
    if (item.isDone) group.answered += 1;
    group.pct = pctOf(group.earned, group.max);
    byKey.set(key, group);
  }
  return [...byKey.values()];
};

/** The section a question opens, or null when it carries on the one before it, or has no section. */
export const sectionStarting = (item: PointScorable, previous: PointScorable | undefined, sections: readonly SectionTally[]): SectionTally | null => {
  if (!item.floor && !item.section) return null;
  const key = groupKey(item.floor, item.section);
  if (previous && groupKey(previous.floor, previous.section) === key) return null;
  return sections.find((section) => section.key === key)
    ?? { key, floor: item.floor ?? null, section: item.section ?? null, sectionOwnerId: item.sectionOwnerId ?? null, earned: 0, max: 0, pct: null, scored: 0, answered: 0 };
};

export const floorPoints = (items: readonly PointScorable[]): FloorTally[] => {
  const byFloor = new Map<string, FloorTally>();
  for (const section of sectionPoints(items)) {
    const key = section.floor ?? '';
    const floor = byFloor.get(key) ?? { floor: section.floor, earned: 0, max: 0, pct: null, sections: [] };
    floor.earned += section.earned;
    floor.max += section.max;
    floor.pct = pctOf(floor.earned, floor.max);
    floor.sections.push(section);
    byFloor.set(key, floor);
  }
  return [...byFloor.values()];
};

export const isPointsScored = (run: { scoringMode?: string | null }): boolean => run.scoringMode === 'POINTS';

/** An audit is finished once it is sent in: its marks stand and nobody approves it. */
export const isFinishedOnMarks = (run: { scoringMode?: string | null; verificationStatus?: string; verifiedAt?: string | null }): boolean =>
  isPointsScored(run) && run.verificationStatus === 'APPROVED' && !run.verifiedAt;

/** A run's scores. An audit's compliance is the marks it scored out of the marks it could, known once every question is answered. */
export const scoresOf = (run: { items: readonly PointScorable[]; scoringMode?: string | null }): RunScores => {
  const scores = runScores(run.items);
  if (!isPointsScored(run)) return scores;
  const scored = run.items.filter((item) => item.isDone && itemPoints(item) !== null);
  const lost = scored.filter(lostMarks);
  return {
    ...scores,
    compliance: scores.done === scores.total ? totalPoints(run.items).pct : null,
    scored: scored.length,
    good: scored.length - lost.length,
    criticalFailed: lost.filter((item) => item.isCritical).length,
  };
};
