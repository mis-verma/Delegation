import { AlarmClock, CircleCheck, Clock, Stamp } from 'lucide-react';
import type { ApprovalKind, ApprovalTat } from '../../../api/reports';
import { EmptyState, Skeleton } from '../../../components';
import { MODULE_LABEL } from '../../../lib/scoreLabels';
import { useStatCountFormat } from '../../../lib/statCount';
import { formatPercent } from '../analytics/analyticsDisplay';
import { BiCard, BiState } from './BiCard';
import { BiFigure } from './BiFigure';
import { BiPill } from './BiPill';
import { BiRing } from './BiRing';
import { cn } from '@/lib/utils';
import { MODULE_COLOR, scoreTone } from './biDashboardData';

const KINDS: ApprovalKind[] = ['checklist', 'ticket', 'delegation'];

const hours = (value: number | null) => {
  if (value == null) return 'No data';
  if (value < 1) return `${Math.max(1, Math.round(value * 60))} min`;
  return value < 48 ? `${Math.round(value * 10) / 10} h` : `${Math.round(value / 24)} days`;
};

const KeyDot = ({ color, label }: { color: string; label: string }) => (
  <span className="inline-flex items-center gap-1.5 t-meta font-medium text-text-secondary">
    <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
    {label}
  </span>
);

const skeleton = (
  <div className="grid grid-cols-2 gap-3" role="status" aria-label="Loading approvals">
    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
  </div>
);

interface BiApprovalsProps {
  data?: ApprovalTat;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

export const BiApprovals = ({ data, loading, error, onRetry }: BiApprovalsProps) => {
  const count = useStatCountFormat();
  const rate = data?.rate ?? null;
  const empty = !!data && data.met + data.breached + data.pending === 0 && data.waiting.total.now === 0;
  const over = data?.waiting.total.over24h ?? 0;
  const busiest = data ? KINDS.reduce<ApprovalKind | null>((best, k) => (data.waiting[k].now > (best ? data.waiting[best].now : 0) ? k : best), null) : null;
  return (
    <BiCard
      icon={Stamp}
      title="Approvals"
      hint={data ? `Decided within ${data.windowHours} hours counts as on time` : undefined}
    >
      <BiState loading={loading} error={error} onRetry={onRetry} skeleton={skeleton}>
        {!data || empty ? (
          <EmptyState icon={Stamp} title="No approvals in this period" description="Approval speed shows once work is sent for a decision." size="compact" />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <BiFigure label="Decided on time" value={formatPercent(rate)} tone={scoreTone(rate)} badge={<BiPill tone={data.breached > 0 ? 'bad' : 'good'}>{count(data.breached)} late</BiPill>} />
              <BiFigure label="Average decision" value={hours(data.avgDecisionHours)} badge={<BiPill tone="neutral" icon={CircleCheck}>{count(data.decided)} decided</BiPill>} />
              <BiFigure label="Waiting now" value={count(data.waiting.total.now)} badge={busiest && <BiPill tone="brand" icon={Clock}>{count(data.waiting[busiest].now)} {MODULE_LABEL[busiest].toLowerCase()}</BiPill>} />
              <BiFigure
                label="Waiting over a day"
                value={count(over)}
                tone={over > 0 ? 'text-danger' : undefined}
                badge={<BiPill tone={over > 0 ? 'bad' : 'good'} icon={AlarmClock}>{over > 0 ? 'Chase these' : 'All clear'}</BiPill>}
              />
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="t-meta flex-1 font-display font-semibold text-text-secondary">By module</span>
                <KeyDot color="var(--color-success)" label="On time" />
                <KeyDot color="var(--color-danger)" label="Late" />
              </div>
              <ul className="grid grid-cols-3 gap-2">
                {KINDS.map((kind) => {
                  const k = data.byKind[kind];
                  const total = k.met + k.breached;
                  const avg = data.avgDecisionHoursByKind[kind];
                  return (
                    <li key={kind} className="flex min-w-0 flex-col items-center gap-2 rounded-xl bg-surface-hover/50 px-2 py-3 text-center">
                      <BiRing
                        segments={[{ key: 'met', value: k.met, color: 'var(--color-success)' }, { key: 'late', value: k.breached, color: 'var(--color-danger)' }]}
                        size={64}
                        thickness={8}
                        label={total ? `${MODULE_LABEL[kind]}: ${k.met} on time, ${k.breached} late` : `${MODULE_LABEL[kind]}: no decisions`}
                      >
                        <span className={cn('t-card font-display font-bold tabular-nums', total ? 'text-text' : 'text-text-light')}>{total ? `${Math.round((k.met / total) * 100)}%` : '–'}</span>
                      </BiRing>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: MODULE_COLOR[kind] }} aria-hidden />
                        <span className="t-meta truncate font-display font-semibold text-text">{MODULE_LABEL[kind]}</span>
                      </span>
                      {avg == null ? (
                        <span className="t-meta text-text-light">No decisions</span>
                      ) : (
                        <span className="flex items-center gap-1 t-meta tabular-nums text-text-muted" title="Average time to decide">
                          <Clock className="size-3.5 shrink-0" aria-hidden />
                          {hours(avg)} avg
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </BiState>
    </BiCard>
  );
};
