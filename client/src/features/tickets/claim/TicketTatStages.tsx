import { memo, useMemo } from 'react';
import { Timer, UserCheck, Wrench, type LucideIcon } from 'lucide-react';
import { StatBox, StatRow } from '../../../components/statRow';
import { useSharedNow } from '../../../lib/useSharedNow';
import type { Ticket } from '../../../api/ticket';
import { formatTatSpan, ticketTatStages, type TatStageKey } from './tatStages';

const LOOK: Record<TatStageKey, { icon: LucideIcon; iconTone: string }> = {
  assign: { icon: UserCheck, iconTone: 'bg-priority-medium' },
  work: { icon: Wrench, iconTone: 'bg-success-strong' },
  total: { icon: Timer, iconTone: 'bg-priority-critical' },
};

export const TicketTatStages = memo(({ ticket }: { ticket: Ticket }) => {
  const now = useSharedNow();
  const stages = useMemo(() => ticketTatStages(ticket, now), [ticket, now]);
  if (stages.length < 2) return null;

  return (
    <section aria-label="Time taken" className="flex flex-col gap-2">
      <h2 className="t-card font-display font-bold text-text">Time taken</h2>
      <StatRow count={stages.length}>
        {stages.map(({ key, label, hint, ms, running, late, note }) => (
          <StatBox
            key={key}
            label={label}
            {...LOOK[key]}
            hint={hint}
            value={ms === null ? '–' : formatTatSpan(ms)}
            note={late ? `Late · ${note}` : note}
            tone={late ? 'bad' : 'plain'}
            live={running}
          />
        ))}
      </StatRow>
    </section>
  );
});
TicketTatStages.displayName = 'TicketTatStages';
