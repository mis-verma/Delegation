import type { ChecklistDecision } from './useChecklistDecisions';

export const FULL_DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const TIME_ONLY = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

export const parseAt = (value: string): Date | null => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** How many questions went back. Null for an approval, or when the whole checklist was sent back. */
export const sentBackLabelOf = ({ action, itemCount }: Pick<ChecklistDecision, 'action' | 'itemCount'>): string | null =>
  action !== 'APPROVE' && itemCount ? `${itemCount} ${itemCount === 1 ? 'question' : 'questions'} sent back` : null;
