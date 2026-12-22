import { ListChecks } from 'lucide-react';
import type { ExplorerRow } from '../../../api/scores';
import { EmptyState, Skeleton } from '../../../components';
import { MODULE_LABEL, type ScoreModule } from '../../../lib/scoreLabels';
import { useStatCountFormat } from '../../../lib/statCount';
import { BiCard, BiState } from './BiCard';
import { BiPill } from './BiPill';
import { BiRing } from './BiRing';
import { MODULE_COLOR, MODULES, MODULES_FOR, outcomeOf, type BiModule, type Outcome, type PillTone } from './biDashboardData';

const SEGMENTS: { key: keyof Omit<Outcome, 'due'>; label: string; color: string; tone: PillTone }[] = [
  { key: 'onTime', label: 'on time', color: 'var(--color-success)', tone: 'good' },
  { key: 'late', label: 'late', color: 'color-mix(in oklab, var(--color-danger) 45%, var(--color-surface))', tone: 'neutral' },
  { key: 'notDone', label: 'not done', color: 'var(--color-danger)', tone: 'bad' },
  { key: 'open', label: 'open', color: 'color-mix(in oklab, var(--color-text-muted) 40%, var(--color-surface))', tone: 'neutral' },
];

const skeleton = (
  <div className="flex flex-col gap-4" role="status" aria-label="Loading the outcomes">
    {MODULES.map((m) => <Skeleton key={m} className="h-20 rounded-xl" />)}
  </div>
);

interface BiOutcomesProps {
  total?: ExplorerRow;
  module: BiModule;
  loading: boolean;
  updating?: boolean;
  error: boolean;
  onRetry: () => void;
}

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Open items are not yet due, so they sit outside "due": the ring's whole is every item, open ones included. */
const itemsOf = (o: Outcome) => o.onTime + o.late + o.notDone + o.open;

/** One module on its own has the whole card, so its ring grows and each outcome gets a line with its share. */
const OneModule = ({ module, outcome, count }: { module: ScoreModule; outcome: Outcome; count: (n: number) => string }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-6">
    <BiRing
      segments={SEGMENTS.map((s) => ({ key: s.key, value: outcome[s.key], color: s.color }))}
      size={160}
      thickness={16}
      label={`${MODULE_LABEL[module]}: ${SEGMENTS.map((s) => `${outcome[s.key]} ${s.label}`).join(', ')}`}
    >
      <span className="t-figure font-figure font-bold tabular-nums text-text">{share(outcome.onTime, outcome.due)}%</span>
      <span className="t-meta text-text-muted">on time</span>
    </BiRing>
    <ul className="flex w-full flex-col divide-y divide-border">
      {SEGMENTS.map((s) => (
        <li key={s.key} className="flex items-center gap-2 py-2">
          <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
          <span className="flex-1 text-sm text-text-secondary first-letter:uppercase">{s.label}</span>
          <span className="text-sm font-semibold tabular-nums text-text">{count(outcome[s.key])}</span>
          <span className="w-10 text-right t-meta tabular-nums text-text-muted">{share(outcome[s.key], itemsOf(outcome))}%</span>
        </li>
      ))}
    </ul>
  </div>
);

export const BiOutcomes = ({ total, module, loading, updating, error, onRetry }: BiOutcomesProps) => {
  const count = useStatCountFormat();
  const rows = total ? MODULES_FOR[module].map((m) => ({ module: m, outcome: outcomeOf(total[m]) })) : [];
  const totalDue = rows.reduce((sum, r) => sum + r.outcome.due, 0);
  return (
    <BiCard
      icon={ListChecks}
      title="Where the work ended up"
      hint="Every item that fell due in the period"
      action={totalDue > 0 ? <BiPill tone="brand">{count(totalDue)} due</BiPill> : undefined}
      updating={updating}
    >
      <BiState loading={loading} error={error} onRetry={onRetry} skeleton={skeleton}>
        {totalDue > 0 && rows.length === 1 && <OneModule module={rows[0].module} outcome={rows[0].outcome} count={count} />}
        {totalDue > 0 && rows.length > 1 && (
          <ul className="flex flex-1 flex-col justify-around gap-4">
            {rows.map(({ module, outcome }) => {
              const idle = itemsOf(outcome) === 0;
              return (
                <li key={module} className="flex items-center gap-4">
                  <BiRing
                    segments={SEGMENTS.map((s) => ({ key: s.key, value: outcome[s.key], color: s.color }))}
                    size={84}
                    thickness={9}
                    label={idle ? `${MODULE_LABEL[module]}: nothing due` : SEGMENTS.map((s) => `${outcome[s.key]} ${s.label}`).join(', ')}
                  >
                    {idle ? (
                      <span className="t-meta font-display font-semibold text-text-light">–</span>
                    ) : (
                      <>
                        <span className="t-card font-display font-bold tabular-nums text-text">{share(outcome.onTime, outcome.due)}%</span>
                        <span className="t-meta text-text-muted">on time</span>
                      </>
                    )}
                  </BiRing>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: MODULE_COLOR[module] }} aria-hidden />
                      <span className="t-card flex-1 font-display font-semibold text-text">{MODULE_LABEL[module]}</span>
                      <span className="t-meta tabular-nums text-text-muted">{count(outcome.due)} due</span>
                    </div>
                    {idle ? (
                      <span className="t-meta text-text-muted">Nothing due in this period</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {SEGMENTS.filter((s) => outcome[s.key] > 0).map((s) => (
                          <BiPill key={s.key} tone={s.tone} dot={s.color}>{count(outcome[s.key])} {s.label}</BiPill>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {totalDue === 0 && (
          <EmptyState icon={ListChecks} title="Nothing fell due" description="No checklists, tickets or delegations were due in this period." size="compact" />
        )}
      </BiState>
    </BiCard>
  );
};
