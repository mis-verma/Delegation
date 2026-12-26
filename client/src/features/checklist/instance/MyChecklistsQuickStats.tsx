import { memo } from 'react';
import { StatusFigureStats, type StatusFigureItem } from '../../dashboard/StatusFigureStats';
import { WINDOW_LABEL, type WindowUnit } from './cadenceWindow';

export type MyChecklistsQuickFilterKey = 'pending' | 'completed' | 'due' | 'overdue';

export interface MyChecklistsQuickFilterCounts {
  pending: number;
  completed: number;
  due: number;
  overdue: number;
}

const TAP = 'Tap to show only these, tap again to show all.';

const itemsFor = (unit: WindowUnit, doneToday: boolean): readonly StatusFigureItem<MyChecklistsQuickFilterKey>[] => {
  const period = WINDOW_LABEL[unit];
  const inPeriod = period.toLowerCase();
  return [
    { key: 'pending', kind: 'pending', label: 'Not done', note: period, help: `Checklists you still have to finish ${inPeriod}. ${TAP}` },
    doneToday
      ? { key: 'completed', kind: 'completed', label: 'Done today', short: 'Done', note: 'Today', help: `Checklists you finished today. ${TAP}` }
      : { key: 'completed', kind: 'completed', label: 'Done', note: period, help: `Checklists you finished ${inPeriod}. ${TAP}` },
    { key: 'due', kind: 'due', label: 'In time', note: 'Not late yet', help: `Checklists still inside their time ${inPeriod}. ${TAP}` },
    { key: 'overdue', kind: 'late', label: 'Missed', note: period, help: `Checklists that closed before they were finished ${inPeriod}. ${TAP}` },
  ];
};

interface MyChecklistsQuickStatsProps {
  counts: MyChecklistsQuickFilterCounts;
  /** The period the figures count. */
  unit: WindowUnit;
  /** Done counts today only, not the whole period. */
  doneToday: boolean;
  active: MyChecklistsQuickFilterKey | null;
  onToggle: (key: MyChecklistsQuickFilterKey) => void;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const MyChecklistsQuickStats = memo(({ unit, doneToday, ...props }: MyChecklistsQuickStatsProps) => (
  <StatusFigureStats items={itemsFor(unit, doneToday)} label="Checklist figures" {...props} />
));
MyChecklistsQuickStats.displayName = 'MyChecklistsQuickStats';
