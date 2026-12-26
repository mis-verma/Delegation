import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CompactCard, COMPACT_CARD_NAME, COMPACT_CARD_TITLE, IconChip } from '../../../components';
import { DateBadge, type DateBadgeTone } from './DateBadge';
import { asUtc, daysUntil, WEEKDAY, whenLabel } from './holidayDates';

export interface DayFact {
  icon: LucideIcon;
  tone: string;
  label: string;
}

interface DayCardProps {
  date: string;
  today: string;
  title: string;
  tone: DateBadgeTone;
  /** Who works that day comes first. */
  facts: readonly DayFact[];
  /** Makes the whole card open it. */
  onOpen?: () => void;
  menu?: ReactNode;
  busy?: boolean;
}

/** One dated entry, a holiday or an extra working day. */
export const DayCard = ({ date, today, title, tone, facts, onOpen, menu, busy }: DayCardProps) => {
  const day = asUtc(date);
  const diff = daysUntil(date, today);
  const past = diff < 0;
  const nameTone = past ? 'text-text-secondary' : 'text-text';
  const line = [WEEKDAY.format(day), whenLabel(diff)];
  return (
    <CompactCard
      busy={busy}
      menu={menu}
      lead={<DateBadge date={day} tone={past ? 'muted' : tone} past={past} />}
      title={onOpen
        ? <button type="button" onClick={onOpen} className={cn(COMPACT_CARD_TITLE, nameTone)}>{title}</button>
        : <span className={cn(COMPACT_CARD_NAME, nameTone)}>{title}</span>}
      tags={<span className="t-meta font-display text-text-muted">{line.filter(Boolean).join(' · ')}</span>}
      phoneLine={[...line, facts[0]?.label]}
    >
      <div className="flex flex-wrap gap-1.5">
        {facts.map(({ icon, tone: factTone, label }) => <IconChip key={label} disc icon={icon} tone={factTone} label={label} title={label} />)}
      </div>
    </CompactCard>
  );
};
