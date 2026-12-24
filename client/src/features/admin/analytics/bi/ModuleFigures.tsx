import type { ExplorerRow } from '../../../../api/scores';
import { InlineError } from '../../../../components';
import { DeltaBadge } from '../../../../components/deltaBadge/DeltaBadge';
import { asDelta, formatPctFixed } from '../../../../lib/percent';
import { MODULE_LABEL } from '../../../../lib/scoreLabels';
import { FigureStrip } from '../../../dashboard/FigureStrip';
import { figureToneOf } from '../../../dashboard/scoreTone';
import { BI_MODULES, deltaOf, rowValue, type BiModule } from './biMetrics';

const KEYS: readonly BiModule[] = ['all', ...BI_MODULES];

const detailOf = (total: ExplorerRow, key: BiModule) => {
  if (key === 'all') return total.totalDue === 0 ? 'Nothing due' : `${total.totalDue} due`;
  const block = total[key];
  if (block.due === 0) return 'Nothing due';
  return `${block.done} of ${block.due} done${block.late > 0 ? `, ${block.late} late` : ''}`;
};

interface ModuleFiguresProps {
  total: ExplorerRow | undefined;
  /** The same figures one period earlier, for the change beside each score. */
  before?: ExplorerRow;
  selected: BiModule;
  onSelect: (module: BiModule) => void;
  updating?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

/** The score, then each kind of work. Pressing one shows only that kind in the chart below. */
export const ModuleFigures = ({ total, before, selected, onSelect, updating = false, isError = false, onRetry }: ModuleFiguresProps) => {
  if (isError && !total) return <InlineError message="Couldn't load the scores." onRetry={onRetry} />;
  return (
    <FigureStrip
      label="Scores, press one to see only that kind of work"
      updating={updating}
      figures={KEYS.map((key) => {
        const value = total ? rowValue(total, key, 'score') : null;
        return {
          key,
          label: key === 'all' ? 'Overall score' : MODULE_LABEL[key],
          short: key === 'all' ? 'Score' : undefined,
          value,
          format: formatPctFixed,
          decimals: 1,
          tone: figureToneOf(value),
          change: <DeltaBadge delta={asDelta(deltaOf(value, before && rowValue(before, key, 'score')), '%')} />,
          caption: total && detailOf(total, key),
          loading: !total,
          selected: selected === key,
          onClick: () => onSelect(key),
        };
      })}
    />
  );
};
