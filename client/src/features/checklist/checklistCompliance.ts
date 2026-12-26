import type { ChecklistInstanceItem } from '../../api/checklistInstances';
import { modelOf, type AnswerVerdict } from './questionTypes/model';
import { AUDIT_PASS_PCT, auditItemScore, auditMissedCritical, auditPasses, auditPct, type AuditPerson } from './auditScore';

export type { AnswerVerdict };

export type Scorable = Pick<
  ChecklistInstanceItem,
  'itemType' | 'isDone' | 'isNotApplicable' | 'sendBackCount' | 'reviewTicketId' | 'booleanAnswer' | 'textValue' | 'numericValue' | 'acceptableAnswers' | 'acceptableMin' | 'acceptableMax'
> & { isCritical?: boolean; waivedAt?: string | null; waiveReason?: string | null; submissions?: readonly AuditPerson[] };

const auditScoreOf = (item: Scorable): number | null => (item.itemType === 'AUDIT' ? auditItemScore(item.submissions) : null);

export const wasSentBack = (item: Pick<Scorable, 'sendBackCount'>): boolean => item.sendBackCount > 0;

/** Good or bad by the question's own rule, whatever happened to it in review. */
export const ruleVerdict = (item: Scorable): AnswerVerdict | null => {
  if (!item.isDone) return null;
  if (item.itemType === 'AUDIT') {
    const score = auditScoreOf(item);
    return score === null ? null : auditPasses(score, auditMissedCritical(item.submissions)) ? 'good' : 'bad';
  }
  const accepted = item.acceptableAnswers ?? [];
  const kind = modelOf(item.itemType).scoring;
  if (kind === 'boolean') {
    if (!accepted.length || !item.booleanAnswer) return null;
    return accepted.includes(item.booleanAnswer) ? 'good' : 'bad';
  }
  if (kind === 'choice') {
    if (!accepted.length || !item.textValue) return null;
    return accepted.includes(item.textValue) ? 'good' : 'bad';
  }
  if (kind === 'range') {
    const { acceptableMin: min, acceptableMax: max, numericValue: value } = item;
    if ((min == null && max == null) || value == null) return null;
    return (min == null || value >= min) && (max == null || value <= max) ? 'good' : 'bad';
  }
  return null;
};

export const answerVerdict = (item: Scorable): AnswerVerdict | null => {
  if (item.isNotApplicable || item.waivedAt) return null;
  return wasSentBack(item) ? 'bad' : ruleVerdict(item);
};

const BOOLEAN_LABEL: Record<string, Record<string, string>> = {
  YES_NO: { YES: 'Yes', NO: 'No' },
  PASS_FAIL: { YES: 'Pass', NO: 'Fail' },
};

export const complianceReason = (item: Scorable): string | null => {
  if (item.isNotApplicable || item.waivedAt) return null;
  if (wasSentBack(item)) {
    return item.reviewTicketId
      ? 'Counts against compliance. A correction ticket is still open on this answer.'
      : 'Counts against compliance. A reviewer sent this question back, and it still counts as a miss after it is redone.';
  }
  if (answerVerdict(item) !== 'bad') return null;
  if (item.itemType === 'AUDIT') {
    const score = auditScoreOf(item);
    if (score === null) return null;
    return auditMissedCritical(item.submissions)
      ? `Counts against compliance. A critical item was missed, so the team check fails (score ${auditPct(score)}%).`
      : `Counts against compliance. The team check scored ${auditPct(score)}%, below the ${AUDIT_PASS_PCT}% pass line.`;
  }
  const accepted = item.acceptableAnswers ?? [];
  if (modelOf(item.itemType).scoring === 'range') {
    const { acceptableMin: min, acceptableMax: max } = item;
    const range = min != null && max != null ? `between ${min} and ${max}` : min != null ? `${min} or more` : `${max} or less`;
    return `Counts against compliance. The accepted answer is ${range}.`;
  }
  const labels = BOOLEAN_LABEL[item.itemType];
  const words = accepted.map((a) => labels?.[a] ?? a).join(' or ');
  return `Counts against compliance. The accepted answer is ${words}.`;
};

export const waiveNotice = (item: Scorable): string | null =>
  item.waivedAt ? `Waived by a reviewer, so it does not count against compliance.${item.waiveReason ? ` Reason: ${item.waiveReason}` : ''}` : null;

export const countsAgainstCompliance = (item: Scorable): boolean => {
  if (item.isNotApplicable || item.waivedAt) return false;
  if (wasSentBack(item)) return true;
  if (item.itemType === 'AUDIT') {
    const score = item.isDone ? auditScoreOf(item) : null;
    return score !== null && score < 1;
  }
  return answerVerdict(item) === 'bad';
};

export type RunScores = {
  done: number;
  total: number;
  completion: number;
  compliance: number | null;
  scored: number;
  good: number;
  criticalFailed: number;
};

export const runScores = (items: readonly Scorable[]): RunScores => {
  let total = 0;
  let done = 0;
  let scored = 0;
  let good = 0;
  let weightedScored = 0;
  let weightedGood = 0;
  let criticalFailed = 0;
  for (const item of items) {
    if (!item.isNotApplicable) {
      total += 1;
      if (item.isDone) done += 1;
    }
    const verdict = answerVerdict(item);
    if (verdict !== null) {
      const weight = item.isCritical ? 2 : 1;
      scored += 1;
      weightedScored += weight;
      const auditScore = wasSentBack(item) ? null : auditScoreOf(item);
      if (auditScore !== null) {
        weightedGood += weight * auditScore;
        if (verdict === 'good') good += 1;
        else if (item.isCritical) criticalFailed += 1;
      } else if (verdict === 'good') {
        good += 1;
        weightedGood += weight;
      } else if (item.isCritical) {
        criticalFailed += 1;
      }
    }
  }
  return {
    done,
    total,
    completion: total ? Math.round((done / total) * 100) : items.length ? 100 : 0,
    compliance: weightedScored ? Math.round((weightedGood / weightedScored) * 100) : null,
    scored,
    good,
    criticalFailed,
  };
};
