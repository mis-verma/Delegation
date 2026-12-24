import { StatusFigureStats, type StatusFigureItem } from '../../dashboard/StatusFigureStats';
import { formatWholePct } from '../../../lib/percent';

export interface FillFigure<K extends string> extends StatusFigureItem<K> {
  count: number;
  /** Set for a rate: it shows as a percentage in place of the count, or a dash when null. */
  pct?: number | null;
}

interface FillFiguresProps<K extends string> {
  label: string;
  figures: readonly FillFigure<K>[];
  isLoading?: boolean;
  active?: K | null;
  onToggle?: (key: K) => void;
}

/** The one row of figures every Checklist Fill tab opens with. */
export const FillFigures = <K extends string>({ figures, ...rest }: FillFiguresProps<K>) => (
  <StatusFigureStats
    {...rest}
    items={figures}
    counts={Object.fromEntries(figures.map((f) => [f.key, f.count])) as Record<K, number>}
    display={Object.fromEntries(
      figures.filter((f) => f.pct !== undefined).map((f) => [f.key, f.pct == null ? '–' : formatWholePct(f.pct)]),
    ) as Partial<Record<K, string>>}
  />
);
