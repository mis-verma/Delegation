import { Building2, CalendarCheck, CalendarX, Hourglass, UserPlus, Users } from 'lucide-react';
import type { LeaveStats } from '../../../api/leave';
import { Skeleton } from '../../../components';
import { useStatCountFormat } from '../../../lib/statCount';
import { cn } from '@/lib/utils';
import { BiCard, BiState } from './BiCard';
import { BiFigure } from './BiFigure';
import { BiPill } from './BiPill';
import { BiRing } from './BiRing';

const skeleton = (
  <div className="grid grid-cols-2 gap-3" role="status" aria-label="Loading people">
    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
  </div>
);

const TILE_COLUMNS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' };

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

interface BiPeopleProps {
  leave?: LeaveStats;
  /** People, and departments when there is more than one, with work due in the current view. */
  peopleWithWork?: number;
  departmentsWithWork?: number;
  scopeLabel?: string;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

export const BiPeople = ({ leave, peopleWithWork, departmentsWithWork, scopeLabel, loading, error, onRetry }: BiPeopleProps) => {
  const counts = leave?.headcount;
  const count = useStatCountFormat();
  const busiest = leave?.byDepartment.slice(0, 4) ?? [];
  return (
    <BiCard
      icon={Users}
      title="People and leave"
      hint={scopeLabel ? `${scopeLabel}: headcount today, leave in the period` : 'Headcount today, leave inside the period'}
      action={leave ? <BiPill tone="brand" icon={CalendarCheck}>{days(leave.personDays)} off</BiPill> : undefined}
    >
      <BiState loading={loading} error={error} onRetry={onRetry} skeleton={skeleton}>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <BiFigure
              label="Active people"
              value={counts ? count(counts.active) : '–'}
              badge={counts && <BiPill tone={counts.joinedLast30Days > 0 ? 'good' : 'neutral'} icon={UserPlus}>{counts.joinedLast30Days} new</BiPill>}
            />
            <BiFigure
              label="People with work due"
              value={peopleWithWork != null ? count(peopleWithWork) : '–'}
              badge={departmentsWithWork != null && <BiPill tone="neutral" icon={Building2}>{departmentsWithWork} {departmentsWithWork === 1 ? 'department' : 'departments'}</BiPill>}
            />
            <BiFigure
              label="On leave"
              value={leave ? count(leave.people) : '–'}
              badge={leave && <BiPill tone="brand" icon={CalendarCheck}>{leave.approved} approved</BiPill>}
            />
            <BiFigure
              label="Leave to decide"
              value={leave ? count(leave.pending) : '–'}
              tone={leave && leave.pending > 0 ? 'text-danger' : undefined}
              badge={leave && (leave.pending > 0
                ? <BiPill tone="bad" icon={Hourglass}>Waiting</BiPill>
                : <BiPill tone="neutral" icon={CalendarX}>{leave.declined} declined</BiPill>)}
            />
          </div>
          {busiest.length > 0 && leave && (
            <div className="flex flex-col gap-3">
              <span className="t-meta font-display font-semibold text-text-secondary">Most days away, by department</span>
              {/* No lone tile on a second row: four teams go two by two on a phone, fewer stay in one row. */}
              <ul className={cn('grid gap-2', TILE_COLUMNS[busiest.length])}>
                {busiest.map((d) => (
                  <li key={d.id ?? 'none'} className="flex min-w-0 flex-col items-center gap-2 rounded-xl bg-surface-hover/50 px-2 py-3 text-center">
                    {/* Each team's share of all the days off in the period. */}
                    <BiRing
                      segments={[{ key: 'days', value: d.personDays, color: 'var(--color-primary-500)' }]}
                      total={Math.max(leave.personDays, d.personDays)}
                      size={busiest.length > 3 ? 56 : 64}
                      thickness={busiest.length > 3 ? 7 : 8}
                      label={`${d.name}: ${days(d.personDays)} of ${days(leave.personDays)} off`}
                    >
                      <span className="t-card font-display font-bold tabular-nums text-text">{d.personDays}</span>
                    </BiRing>
                    <span title={d.name} className="t-meta line-clamp-2 w-full break-words font-display font-semibold leading-snug text-text">{d.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </BiState>
    </BiCard>
  );
};
