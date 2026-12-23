import { Check, CornerUpLeft, type LucideIcon } from 'lucide-react';
import type { ChecklistDecision } from './useChecklistDecisions';

interface DecisionLook {
  label: string;
  icon: LucideIcon;
  tile: string;
  text: string;
}

const SENT_BACK: DecisionLook = { label: 'Sent back', icon: CornerUpLeft, tile: 'bg-danger/12 text-danger', text: 'text-danger' };

export const DECISION_LOOK: Record<ChecklistDecision['action'], DecisionLook> = {
  APPROVE: { label: 'Approved', icon: Check, tile: 'bg-success/15 text-success', text: 'text-success' },
  REJECT: SENT_BACK,
  SEND_BACK: SENT_BACK,
};

export const FULL_DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const TIME_ONLY = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

export const parseAt = (value: string): Date | null => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** How many questions went back. Null for an approval, or when the whole checklist was sent back. */
export const sentBackLabelOf = ({ action, itemCount }: Pick<ChecklistDecision, 'action' | 'itemCount'>): string | null =>
  action !== 'APPROVE' && itemCount ? `${itemCount} ${itemCount === 1 ? 'question' : 'questions'} sent back` : null;
