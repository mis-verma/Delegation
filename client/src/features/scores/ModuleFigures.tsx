import { cn } from '@/lib/utils';
import { SCORE_LABEL } from '../../lib/scoreLabels';
import { ScorePct } from './ScorePct';
import { barTone } from './scoresDisplay';

interface ModuleFiguresProps {
  completion: number | null;
  compliance: number | null;
  onTime: number | null;
}

export const ModuleFigures = ({ completion, compliance, onTime }: ModuleFiguresProps) => {
  const items = [
    { key: 'completion', label: SCORE_LABEL.completion, value: completion },
    { key: 'compliance', label: SCORE_LABEL.compliance, value: compliance },
    { key: 'onTime', label: SCORE_LABEL.onTime, value: onTime },
  ] as const;
  return (
    <dl className="grid grid-cols-3 divide-x divide-border/50">
      {items.map((f, i) => (
        <div key={f.key} className={cn('flex min-w-0 flex-col gap-1.5', i > 0 && 'pl-2.5 sm:pl-3')}>
          <dt className="truncate t-meta text-text-muted">{f.label}</dt>
          <dd className="t-stat font-display leading-tight"><ScorePct value={f.value} strong /></dd>
          <span className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
            <span className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', barTone(f.value))} style={{ width: `${f.value === null ? 0 : Math.max(4, Math.min(100, f.value))}%` }} />
          </span>
        </div>
      ))}
    </dl>
  );
};
