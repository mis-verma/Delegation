import { cn } from '@/lib/utils';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import { pctText } from './reportClasses';

const ringTone = (pct: number) => (pct >= 90 ? 'text-success' : pct >= 70 ? 'text-warning' : 'text-danger');

/** A static ring, so a print never catches it mid-animation. */
export const ScoreRing = ({ pct, label }: { pct: number | null; label: string }) => {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 72 72" className="size-14 shrink-0 -rotate-90 sm:size-18 print:size-18" role="img" aria-label={`${label} ${pctText(pct)}`}>
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" className="stroke-border" />
        {pct !== null && (
          <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke="currentColor"
            strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, pct)) / 100)} className={ringTone(pct)} />
        )}
      </svg>
      <div className="flex flex-col gap-0.5">
        <span className={cn('t-stat font-figure font-extrabold tabular-nums leading-none', pct === null ? 'text-text-muted' : complianceToneClass(pct))}>{pctText(pct)}</span>
        <span className="t-meta font-display font-semibold text-text-muted">{label}</span>
      </div>
    </div>
  );
};
