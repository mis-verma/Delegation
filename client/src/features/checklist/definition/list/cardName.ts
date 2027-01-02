import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';

const SAME_WORDS: Record<ChecklistRecurrence, string> = {
  DAILY: 'daily',
  TWICE_WEEKLY: 'twice[ -]weekly|twice a week',
  WEEKLY: 'weekly',
  TWICE_MONTHLY: 'twice[ -]monthly|twice a month',
  MONTHLY: 'monthly',
  QUARTERLY: 'quarterly',
  YEARLY: 'yearly|annual',
  ONE_TIME: 'one[ -]time',
};

/** Where a name, or the part before its brackets or dash, ends. */
const PART_END = '(?=\\s*(?:$|[()[\\]|:,–—]|-\\s))';
/** "Daily and weekly", "half yearly" or "daily-use" is one thing said together, so no part of it is taken out. */
const JOINED_BEFORE = '(?<!(?:[&/+]|\\b(?:and|or|once|twice|half|every|non))\\s*|\\p{L}-)';
const JOINED_AFTER = '(?!\\s*(?:[&/+]|and\\b|or\\b)|-\\p{L})';
const CHECKLIST_WORD = 'check[ -]?lists?';

/**
 * A checklist's name without what its card already says: how often it repeats, and that it is a checklist.
 * "Sales Team Daily Checklist (Solan)" reads "Sales Team (Solan)". A name that is nothing else stays whole.
 */
export const cardName = (name: string, recurrence: ChecklistRecurrence | undefined): string => {
  const repeat = recurrence && SAME_WORDS[recurrence];
  let short = name.trim().replace(new RegExp(`\\b${CHECKLIST_WORD}${PART_END}`, 'giu'), ' ');
  if (repeat) short = short.replace(new RegExp(`${JOINED_BEFORE}\\b(?:${repeat})\\b${JOINED_AFTER}`, 'giu'), ' ');
  short = short
    .replace(/[([]\s*[)\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s|:,–—-]+|[\s|:,–—-]+$/g, '');
  return short.length > 2 && /^[\p{L}\p{N}]/u.test(short) ? short[0].toUpperCase() + short.slice(1) : name;
};
