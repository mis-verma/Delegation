import { CircleCheckBig, Hourglass, ShieldCheck } from 'lucide-react';
import { useNow } from '../../lib/useNow';
import { formatSpan, type Completion, type Compliance, type ItemScore } from '../../lib/itemScore';
import { StatBox, StatRow, type StatTone } from '../statRow';

interface ItemScoreCardProps {
  scoreAt: (now: number) => ItemScore;
  noun: string;
}

type Figure = { value: string; tone: StatTone };

const COMPLETION: Record<Completion, Figure> = {
  done: { value: 'Done', tone: 'good' },
  not_done: { value: 'Not done', tone: 'bad' },
  not_counted: { value: 'Not yet', tone: 'quiet' },
};

const COMPLIANCE: Record<Compliance, Figure> = {
  on_time: { value: 'On time', tone: 'good' },
  late: { value: 'Late', tone: 'bad' },
  missed: { value: 'Missed', tone: 'bad' },
  reopened: { value: 'Reopened', tone: 'bad' },
  not_counted: { value: 'Not yet', tone: 'quiet' },
};

const timeFigure = ({ dueAt, finishedAt }: ItemScore & { dueAt: Date }, now: number): Figure & { label: string } => {
  const gap = (finishedAt?.getTime() ?? now) - dueAt.getTime();
  const value = formatSpan(gap);
  if (finishedAt) return gap <= 0 ? { label: 'Early by', value, tone: 'good' } : { label: 'Late by', value, tone: 'bad' };
  return gap <= 0 ? { label: 'Time left', value, tone: 'plain' } : { label: 'Overdue', value, tone: 'bad' };
};

export const ItemScoreCard = ({ scoreAt, noun }: ItemScoreCardProps) => {
  const now = useNow(30_000);
  const score = scoreAt(now);
  const { dueAt } = score;
  const time = dueAt && timeFigure({ ...score, dueAt }, now);
  const settled = score.completion === 'done' && !!score.finishedAt;
  return (
    <section aria-label="Score" className="flex flex-col gap-2">
      <h3 className="t-card font-display font-bold text-text">Score</h3>
      {score.scored && time ? (
        <StatRow count={3}>
          <StatBox label="Completion" icon={CircleCheckBig} iconTone="bg-success-strong" {...COMPLETION[score.completion]} />
          <StatBox label="Compliance" icon={ShieldCheck} iconTone="bg-priority-medium" {...COMPLIANCE[score.compliance]} />
          <StatBox {...time} icon={Hourglass} iconTone="bg-priority-critical" live={!settled} />
        </StatRow>
      ) : (
        <p className="t-meta text-text-muted">No due time, so this {noun} does not count in the scores.</p>
      )}
      {score.compliance === 'reopened' && (
        <p className="t-meta text-text-muted">Sent back {score.reopenCount === 1 ? 'once' : `${score.reopenCount} times`}, so it counts as not on time.</p>
      )}
    </section>
  );
};
