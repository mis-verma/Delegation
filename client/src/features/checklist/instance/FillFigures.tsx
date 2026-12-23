import { StatusFigureStats, type StatTone, type StatusFigureItem, type StatusKind } from '../../dashboard/StatusFigureStats';
import { StatusPhoneStrip } from '../../dashboard/StatusPhoneStrip';
import { alertTone, doneTone, plainTone, type StatusPhoneItem } from '../../dashboard/statusPhoneItems';
import { formatWholePct } from '../../../lib/percent';
import { fillTone } from './fillCount';

export interface FillFigure<K extends string> {
  key: K;
  kind: StatusKind;
  tone?: StatTone;
  label: string;
  /** A shorter word for the phone strip. */
  short?: string;
  help: string;
  /** A line under the number from 1024px up, such as how it compares with the period before. */
  note?: string;
  count: number;
  /** Set for a rate: it shows as a percentage in place of the count, or a dash when null. */
  pct?: number | null;
  /** A figure to read, not a filter to press. */
  fixed?: boolean;
}

interface FillFiguresProps<K extends string> {
  label: string;
  figures: readonly FillFigure<K>[];
  isLoading?: boolean;
  active?: K | null;
  onToggle?: (key: K) => void;
}

const phoneTone = ({ kind, pct }: { kind: StatusKind; pct?: number | null }) => {
  if (pct !== undefined) return () => (pct === null ? 'text-text-light' : fillTone(pct).text);
  return kind === 'late' ? alertTone : kind === 'completed' ? doneTone : plainTone;
};

/** The one row of figures every Checklist Fill tab opens with: a strip on phones, cards from 640px up. */
export const FillFigures = <K extends string>({ label, figures, isLoading, active, onToggle }: FillFiguresProps<K>) => {
  const counts = Object.fromEntries(figures.map((f) => [f.key, f.count])) as Record<K, number>;
  const display = Object.fromEntries(
    figures.filter((f) => f.pct !== undefined).map((f) => [f.key, f.pct == null ? '–' : formatWholePct(f.pct)]),
  ) as Partial<Record<K, string>>;
  const cards = figures.map<StatusFigureItem<K>>(({ key, kind, tone, label: name, help, note, fixed }) => ({ key, kind, tone, label: name, help, note, fixed }));
  const strip = figures.map<StatusPhoneItem<K>>((f) => ({ key: f.key, label: f.short ?? f.label, tone: phoneTone(f), fixed: f.fixed }));
  const shared = { label, counts, display, isLoading, active, onToggle };
  return (
    <div>
      <StatusPhoneStrip {...shared} items={strip} />
      <div className="hidden sm:block"><StatusFigureStats {...shared} items={cards} /></div>
    </div>
  );
};
