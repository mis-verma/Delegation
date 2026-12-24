import { AlertTriangle, CheckCheck, Clock3, Hourglass, ListChecks, type LucideIcon } from 'lucide-react';
import { StatTiles, type StatTileItem, type StatTileTone } from '../../components/statTiles';

export type StatusKind = 'pending' | 'completed' | 'due' | 'late' | 'total';

/** Icon and colour of one figure. */
export interface StatLook {
  icon: LucideIcon;
  tone: StatTileTone;
}

export interface StatusFigureItem<K extends string> {
  key: K;
  kind: StatusKind;
  /** Its own icon and colour, for a figure outside the five status kinds. */
  look?: StatLook;
  label: string;
  short?: string;
  help: string;
  note?: string;
  /** A figure to read among filters: it does not press. */
  fixed?: boolean;
}

interface StatusFigureStatsProps<K extends string> {
  items: readonly StatusFigureItem<K>[];
  counts: Record<K, number>;
  /** Text shown in place of the count, such as "82%". */
  display?: Partial<Record<K, string>>;
  /** Turns a figure red. Without an entry, only a late figure above zero is red. */
  alerts?: Partial<Record<K, boolean>>;
  active?: K | null;
  /** Without it the figures are read, not pressed. */
  onToggle?: (key: K) => void;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  label: string;
}

const LOOK: Readonly<Record<StatusKind, StatLook>> = {
  pending: { icon: Clock3, tone: 'primary' },
  // Still inside its time is calm news, so it reads blue, not the red that warning is in this theme.
  due: { icon: Hourglass, tone: 'sky' },
  late: { icon: AlertTriangle, tone: 'danger' },
  completed: { icon: CheckCheck, tone: 'success' },
  total: { icon: ListChecks, tone: 'gold' },
};

const RETRY_HELP = "Couldn't load. Tap to try again.";

/** The work figures at the top of a page. Pressing one filters the list under it. */
export const StatusFigureStats = <K extends string>({
  items, counts, display, alerts, active, onToggle, isLoading = false, error = false, onRetry, label,
}: StatusFigureStatsProps<K>) => {
  const failed = error && !isLoading;

  const tiles = items.map<StatTileItem>(({ key, kind, look = LOOK[kind], label: name, short, help, note, fixed }) => {
    const count = counts[key] ?? 0;
    const base = { key, label: name, short, icon: look.icon };
    if (failed) return { ...base, tone: 'quiet', value: null, help: onRetry ? RETRY_HELP : help, onSelect: onRetry };
    return {
      ...base,
      // Nothing late is good news: it only turns red once there is something to chase.
      tone: kind === 'late' && count === 0 ? 'quiet' : look.tone,
      value: display?.[key] ?? count,
      note,
      help,
      alert: alerts?.[key] ?? (kind === 'late' && count > 0),
      ...(onToggle && !fixed && { onSelect: () => onToggle(key), pressed: active === key }),
    };
  });

  return <StatTiles items={tiles} label={label} isLoading={isLoading} />;
};
