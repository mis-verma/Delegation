import { DAY_MS, type ChecklistRisk } from './verificationModel';

type CountKey = 'criticalFailed' | 'badAnswers' | 'missingPhotos' | 'reusedPhotos' | 'oldPhotos' | 'weakPhotos' | 'sentBackTimes';

// The first issue that applies is the one a row names, so the order is most serious first.
const ISSUES: readonly { key: CountKey; one: string; many: string }[] = [
  { key: 'criticalFailed', one: 'critical failed', many: 'critical failed' },
  { key: 'badAnswers', one: 'bad answer', many: 'bad answers' },
  { key: 'missingPhotos', one: 'missing photo', many: 'missing photos' },
  { key: 'reusedPhotos', one: 'reused photo', many: 'reused photos' },
  { key: 'oldPhotos', one: 'old photo', many: 'old photos' },
  { key: 'weakPhotos', one: 'weak photo', many: 'weak photos' },
  { key: 'sentBackTimes', one: 'send-back', many: 'send-backs' },
];

/** The most serious issue in words, and how many other kinds there are. Null for a run with none. */
export const issueLabel = (risk: Pick<ChecklistRisk, CountKey>): string | null => {
  const hits = ISSUES.filter((issue) => risk[issue.key] > 0);
  if (hits.length === 0) return null;
  const [{ key, one, many }] = hits;
  const more = hits.length - 1;
  return `${risk[key]} ${risk[key] === 1 ? one : many}${more > 0 ? ` +${more}` : ''}`;
};

export const scoreOf = (risk: Pick<ChecklistRisk, 'compliance' | 'completion'>): number => risk.compliance ?? risk.completion;

const UNITS: readonly { ms: number; suffix: string }[] = [
  { ms: DAY_MS, suffix: 'd' },
  { ms: 3_600_000, suffix: 'h' },
  { ms: 60_000, suffix: 'm' },
];

/** How long a run has waited, short enough for a table column: 2d, 5h, 12m. */
export const waitedFor = (since: number, now: number): string => {
  const diff = Math.max(0, now - since);
  const unit = UNITS.find((u) => diff >= u.ms);
  return unit ? `${Math.floor(diff / unit.ms)}${unit.suffix}` : 'now';
};
