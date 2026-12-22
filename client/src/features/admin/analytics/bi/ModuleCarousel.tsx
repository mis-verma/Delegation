import { useId } from 'react';
import { BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ExplorerRow } from '../../../../api/scores';
import { InlineError, PANEL_CLASS, Skeleton } from '../../../../components';
import { formatPctFixed, roundPct } from '../../../../lib/percent';
import { CATEGORY_ICON } from '../../../dashboard/categoryLook';
import { DashCardHeader } from '../../../dashboard/DashCardHeader';
import { FigureCard } from '../../../dashboard/FigureCard';
import { figureToneOf } from '../../../dashboard/scoreTone';
import { VividChip } from './VividChip';
import { TONE_TEXT, toneOf } from './vivid';
import { MODULE_LABEL, SCORE_LABEL } from '../../../../lib/scoreLabels';
import { BI_MODULES, rowValue, type BiModule } from './biMetrics';
import { ScoreRing } from './ScoreRing';

const KEYS: readonly BiModule[] = ['all', ...BI_MODULES];

interface ModuleCarouselProps {
  total: ExplorerRow | undefined;
  selected: BiModule;
  onSelect: (module: BiModule) => void;
  updating?: boolean;
  periodLabel?: string;
  isError?: boolean;
  onRetry?: () => void;
}

const titleOf = (key: BiModule) => (key === 'all' ? SCORE_LABEL.overall : MODULE_LABEL[key]);
const pctText = (value: number | null) => (roundPct(value) === null ? 'N/A' : formatPctFixed(value));

const itemCount = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

const detailOf = (total: ExplorerRow, key: BiModule) => {
  if (key === 'all') return total.totalDue === 0 ? 'Nothing due' : `${itemCount(total.totalDue)} due`;
  const block = total[key];
  if (block.due === 0) return 'Nothing due';
  return `${block.done} of ${block.due} done${block.late > 0 ? `, ${block.late} late` : ''}`;
};

export const ModuleCarousel = ({ total, selected, onSelect, updating = false, periodLabel, isError = false, onRetry }: ModuleCarouselProps) => {
  const headingId = useId();

  const body = isError && !total ? (
    <InlineError message="Couldn't load the scores." onRetry={onRetry} />
  ) : !total ? (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" role="status" aria-label="Loading the scores">
      {KEYS.map((k) => (
        <span key={k} className="contents">
          <Skeleton className="h-20 rounded-lg sm:hidden" />
          <Skeleton className="hidden h-36 rounded-xl sm:block" />
        </span>
      ))}
    </div>
  ) : (
    <>
      <div role="group" aria-label="Choose a module" className={cn('grid grid-cols-2 gap-2 sm:hidden', updating && 'opacity-70 transition-opacity')}>
        {KEYS.map((key) => {
          const value = rowValue(total, key, 'score');
          return (
            <FigureCard
              key={key}
              label={titleOf(key)}
              value={roundPct(value)}
              tone={figureToneOf(value)}
              loading={false}
              decimals={1}
              format={formatPctFixed}
              caption={detailOf(total, key)}
              onClick={() => onSelect(key)}
              selected={selected === key}
              compact
            />
          );
        })}
      </div>

      {/* Four open cells, no box each: the one picked gets a soft tint. The Overall cell drops its module list, which only
          repeated the three cells beside it. */}
      <div role="group" aria-label="Choose a module" className={cn('hidden gap-2 sm:grid sm:grid-cols-4', updating && 'opacity-70 transition-opacity')}>
        {KEYS.map((key) => {
          const isAll = key === 'all';
          const value = rowValue(total, key, 'score');
          const tone = toneOf(value);
          const Icon = isAll ? BarChart3 : CATEGORY_ICON[key];
          const isSelected = selected === key;
          const detail = detailOf(total, key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${titleOf(key)}: ${value === null ? 'nothing due' : formatPctFixed(value)}. ${detail}.`}
              onClick={() => onSelect(key)}
              className={cn(
                'flex flex-col gap-3 rounded-xl p-4 text-left outline-none transition-colors duration-150 ease-out cursor-pointer',
                'focus-visible:ring-2 focus-visible:ring-primary-500/50 active:scale-[0.985]',
                isSelected ? 'bg-primary-500/[0.07] dark:bg-primary-500/15' : 'pointer-fine:hover:bg-surface-hover/60',
              )}
            >
              <span className={cn('flex items-center gap-2 t-card font-display font-bold', isSelected ? 'text-text' : 'text-text-secondary')}>
                <Icon className="size-4 shrink-0 text-text-muted" strokeWidth={2.25} aria-hidden="true" />
                {titleOf(key)}
              </span>
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 flex-col gap-2">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={cn('t-stat font-display font-extrabold tabular-nums leading-none', TONE_TEXT[tone])}>{pctText(value)}</span>
                    <VividChip tone={tone} />
                  </span>
                  <span className="t-meta font-medium text-text-muted">{detail}</span>
                </span>
                <span className="hidden shrink-0 @4xl:block"><ScoreRing value={value} size={48} stroke={6} showValue={false} label={titleOf(key)} /></span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );

  return (
    <section aria-labelledby={headingId} className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
      <DashCardHeader
        id={headingId}
        title="Scores"
        action={periodLabel ? <span className="t-meta font-medium text-text-muted tabular-nums">{periodLabel}</span> : undefined}
      />
      <div className="@container p-4 sm:p-5">{body}</div>
    </section>
  );
};
