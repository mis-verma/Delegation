import { FAIR_FROM, GOOD_FROM } from '../../../lib/scoreBands';

export const formatCount = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1));

export const COUNT_HEAD_CLASS = 'w-28 min-w-28 px-3 py-2.5 text-right t-meta font-display font-semibold text-text-secondary whitespace-nowrap';
export const COUNT_CELL_CLASS = 'w-28 min-w-28 px-3 py-2 text-right align-middle';

/** Header help for the Compliance column. */
export const COMPLIANCE_HELP = 'Questions answered OK out of all checked questions due. Questions in a missed checklist count as not OK. Critical questions count twice.';

export const countText = (done: number | undefined, due: number | undefined) =>
  done === undefined || due === undefined || due === 0 ? '' : `${formatCount(done)}/${formatCount(due)}`;

export type FillBand = 'good' | 'fair' | 'low';

export const fillBand = (pct: number): FillBand => (pct >= GOOD_FROM ? 'good' : pct >= FAIR_FROM ? 'fair' : 'low');

export const FILL_TONE: Record<FillBand, { text: string; bar: string }> = {
  good: { text: 'text-vivid-green-text', bar: 'bg-vivid-green' },
  fair: { text: 'text-gold-deep dark:text-gold', bar: 'bg-gold' },
  low: { text: 'text-vivid-red-text', bar: 'bg-vivid-red' },
};

export const fillTone = (pct: number) => FILL_TONE[fillBand(pct)];
