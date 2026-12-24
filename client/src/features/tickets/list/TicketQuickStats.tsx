import { StatusFigureStats, type StatusFigureItem } from "../../dashboard/StatusFigureStats";

export type TicketQuickFilterKey = 'pending' | 'completed' | 'due' | 'delayed';

export interface TicketQuickFilterCounts {
  pending: number;
  completed: number;
  due: number;
  delayed: number;
}

const ITEMS: readonly StatusFigureItem<TicketQuickFilterKey>[] = [
  { key: 'pending', kind: 'pending', label: 'Pending', help: 'Tickets still open. Tap to show only these, tap again to show all.' },
  { key: 'completed', kind: 'completed', label: 'Completed', short: 'Done', help: 'Tickets that are finished. Tap to show only these, tap again to show all.' },
  { key: 'due', kind: 'due', label: 'On time', short: 'On time', help: 'Tickets still open and not past their deadline. Tap to show only these, tap again to show all.' },
  { key: 'delayed', kind: 'late', label: 'Delayed', help: 'Tickets past their deadline. Tap to show only these, tap again to show all.' },
];

interface TicketQuickStatsProps {
  counts: TicketQuickFilterCounts;
  active: TicketQuickFilterKey | null;
  onToggle: (key: TicketQuickFilterKey) => void;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const TicketQuickStats = (props: TicketQuickStatsProps) => (
  <StatusFigureStats items={ITEMS} label="Ticket figures" {...props} />
);
