import { InlineError } from '../../components';
import { DeltaBadge } from '../../components/deltaBadge/DeltaBadge';
import type { ExplorerRow } from '../../api/scores';
import { asDelta, formatPctFixed } from '../../lib/percent';
import { MODULE_LABEL } from '../../lib/scoreLabels';
import { FigureStrip } from '../dashboard/FigureStrip';
import { figureToneOf } from '../dashboard/scoreTone';
import { deltaOf } from '../admin/analytics/bi/biMetrics';
import { figureOf, type OwnerFigure } from './ownerWindow';

const MODULES = ['checklist', 'ticket', 'delegation'] as const;

interface OwnerScoreStripProps {
  total: ExplorerRow | undefined;
  before: ExplorerRow | undefined;
  failed: boolean;
  onRetry: () => void;
  detailHref: string;
}

/** The company score and the three kinds of work behind it, each with its change since the same days before. */
export const OwnerScoreStrip = ({ total, before, failed, onRetry, detailHref }: OwnerScoreStripProps) => {
  if (failed) return <InlineError message="Couldn't load the company score." onRetry={onRetry} />;
  const figures: { key: OwnerFigure; label: string; short?: string }[] = [
    { key: 'all', label: 'Company score', short: 'Score' },
    ...MODULES.map((key) => ({ key, label: MODULE_LABEL[key] })),
  ];
  return (
    <FigureStrip
      label="Company score"
      figures={figures.map(({ key, label, short }) => {
        const now = figureOf(total, key);
        return {
          key,
          label,
          short,
          value: now,
          format: formatPctFixed,
          decimals: 1,
          tone: figureToneOf(now),
          change: <DeltaBadge delta={asDelta(deltaOf(now, figureOf(before, key)), '%')} />,
          caption: total && now === null ? 'Nothing due' : undefined,
          loading: !total,
          to: detailHref,
        };
      })}
    />
  );
};
