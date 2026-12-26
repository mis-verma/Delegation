import type { ReactNode } from 'react';
import { Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../../../components/iconChip';
import { formatPercent } from '../analytics/analyticsDisplay';
import { pillToneFor, type PillTone } from './biDashboardData';

const TONE: Record<PillTone, string> = {
  good: 'bg-success-strong',
  bad: 'bg-alert',
  fair: 'bg-gold-deep',
  neutral: 'bg-solid-muted',
  brand: 'bg-primary-600',
};

interface BiPillProps {
  tone: PillTone;
  icon?: LucideIcon;
  dot?: string;
  title?: string;
  className?: string;
  children: ReactNode;
}

/** The app's one badge in the tones the dashboard needs. `dot` takes a chart colour, so the badge matches its line. */
export const BiPill = ({ tone, icon, dot, title, className, children }: BiPillProps) => (
  <IconChip
    icon={icon}
    tone={dot || (!icon && tone === 'neutral') ? undefined : TONE[tone]}
    toneStyle={dot ? { background: dot } : undefined}
    label={children}
    title={title}
    className={cn('shrink-0', className)}
  />
);

export const DeltaPill = ({ delta }: { delta: number | null }) => {
  if (delta === null) return null;
  const rounded = Math.round(Math.abs(delta) * 10) / 10;
  if (rounded === 0) return <BiPill tone="neutral" icon={Minus} title="Same as the period before">No change</BiPill>;
  const up = delta > 0;
  return (
    <BiPill tone={up ? 'good' : 'bad'} icon={up ? TrendingUp : TrendingDown} title="Compared with the period before">
      {up ? '+' : '−'}{rounded} pts
    </BiPill>
  );
};

export const ScorePill = ({ score, suffix }: { score: number | null | undefined; suffix?: string }) => (
  <BiPill tone={pillToneFor(score)}>
    {formatPercent(score)}{suffix ? ` ${suffix}` : ''}
  </BiPill>
);
