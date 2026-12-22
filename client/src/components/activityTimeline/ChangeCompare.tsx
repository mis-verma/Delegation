import type { ReactNode } from 'react';
import { ArrowRight, type LucideIcon } from 'lucide-react';
import { IconChip } from '../iconChip';
import { TONE, type ActivityTone } from './activityTones';

interface ChangeCompareProps {
  from?: ReactNode;
  to: ReactNode;
  icon: LucideIcon;
  tone?: ActivityTone;
  note?: ReactNode;
}

/** Old value, arrow, new value: the same badges the status and priority changes use. */
export const ChangeCompare = ({ from, to, icon, tone = 'primary', note }: ChangeCompareProps) => (
  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
    {from != null && (
      <>
        <IconChip disc icon={icon} tone={TONE.muted} label={from} className="text-text-muted" />
        <ArrowRight className="size-4 shrink-0 text-text-light" aria-label="changed to" />
      </>
    )}
    <IconChip disc icon={icon} tone={TONE[tone]} label={to} />
    {note && <span className="t-meta font-display font-semibold text-text-muted">{note}</span>}
  </div>
);
