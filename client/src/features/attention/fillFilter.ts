import { AlertTriangle, Repeat, Trophy } from 'lucide-react';
import type { SlidingTabOption } from '../../components';
import type { HeatmapRow } from '../../api/exceptions';
import { FAIR_FROM } from '../../lib/scoreBands';
import { isWaitingToday, todayCellOf } from './fillToday';

/** `waiting` is people who still have something to fill today. It is turned on from the Today card, not from the tabs. */
export type FillFilter = 'all' | 'behind' | 'streak' | 'perfect' | 'waiting';
type FillTabFilter = Exclude<FillFilter, 'waiting'>;

export const matchesFillFilter = (p: HeatmapRow, filter: FillFilter, today: string) => {
  if (filter === 'waiting') return isWaitingToday(todayCellOf(p, today));
  if (filter === 'behind') return p.fillRate != null && p.fillRate < FAIR_FROM;
  if (filter === 'streak') return p.missedStreak >= 2;
  if (filter === 'perfect') return p.due > 0 && p.missed === 0;
  return true;
};

export const fillFilterCounts = (people: HeatmapRow[], today: string): Record<FillTabFilter, number> => ({
  all: people.length,
  behind: people.filter((p) => matchesFillFilter(p, 'behind', today)).length,
  streak: people.filter((p) => matchesFillFilter(p, 'streak', today)).length,
  perfect: people.filter((p) => matchesFillFilter(p, 'perfect', today)).length,
});

export const fillFilterOptions = (counts: Record<FillTabFilter, number>): SlidingTabOption<FillFilter>[] => [
  { value: 'all', label: 'Everyone', shortLabel: 'All', badge: counts.all },
  { value: 'behind', label: 'Behind', icon: AlertTriangle, badge: counts.behind, badgeTone: 'danger' },
  { value: 'streak', label: 'Missed in a row', shortLabel: 'In a row', icon: Repeat, badge: counts.streak },
  { value: 'perfect', label: 'Never missed', shortLabel: 'Perfect', icon: Trophy, badge: counts.perfect },
];
