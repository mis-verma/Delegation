import { memo, useMemo } from 'react';
import { Clock, AlarmClock, CalendarClock, CheckCircle2, Inbox } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { EmptyState } from '../../../components';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { getInstanceView } from '../checklistDisplay';
import type { ChecklistInstance } from '../../../api/checklistInstances';

type BoardStatus = 'due' | 'overdue' | 'completed' | 'upcoming';

interface ColumnConfig {
  key: BoardStatus;
  label: string;
  icon: LucideIcon;
  dot: string;
  containerClass: string;
  headerText: string;
  mobileOrder: string;
}

const COLUMNS: ColumnConfig[] = [
  { key: 'due', label: 'Due', icon: Clock, dot: 'bg-warning', containerClass: 'border-warning/20 bg-warning/[0.04]', headerText: 'text-warning', mobileOrder: 'order-2' },
  { key: 'overdue', label: 'Overdue', icon: AlarmClock, dot: 'bg-danger', containerClass: 'border-danger/20 bg-danger/[0.04]', headerText: 'text-danger', mobileOrder: 'order-1' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, dot: 'bg-success', containerClass: 'border-success/20 bg-success/[0.04]', headerText: 'text-success', mobileOrder: 'order-4' },
];

// Runs that open on a later day (an early-opening weekly or monthly run) are not due yet, so they get their own column, shown only when there are some.
const UPCOMING: ColumnConfig = { key: 'upcoming', label: 'Opens later', icon: CalendarClock, dot: 'bg-primary-500', containerClass: 'border-primary-500/20 bg-primary-500/[0.04]', headerText: 'text-primary-700 dark:text-primary-300', mobileOrder: 'order-3' };

interface BoardColumnProps {
  col: ColumnConfig;
  items: ChecklistInstance[];
  assigneesOf?: (instance: ChecklistInstance) => string;
}

const BoardColumn = memo(({ col, items, assigneesOf }: BoardColumnProps) => (
  <div
    className={`${col.mobileOrder} lg:order-none flex-col gap-2.5 lg:gap-3 lg:rounded-2xl lg:border lg:p-2.5 transition-colors duration-300 ${col.containerClass} max-lg:border-0 max-lg:bg-transparent ${items.length === 0 ? 'hidden lg:flex' : 'flex'}`}
  >
    <div className="flex items-center justify-between gap-2 px-0.5 lg:px-2 lg:py-1.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`size-2 rounded-full shrink-0 ${col.dot}`} aria-hidden="true" />
        <col.icon size={14} className={`shrink-0 ${col.headerText}`} aria-hidden />
        <h3 className={`t-card font-display font-bold truncate ${col.headerText}`}>
          {col.label}
        </h3>
      </div>

      <span className="rounded-full bg-surface px-2 py-0.5 t-meta font-display font-semibold tabular-nums text-text-secondary ring-1 ring-inset ring-border/60">{items.length}</span>
    </div>

    <div className="flex flex-col gap-2.5 lg:gap-3 lg:min-h-40">
      {items.length === 0 ? (
        <EmptyState size="compact" icon={Inbox} title="Nothing here" />
      ) : (
        items.map((instance) => (
          <ChecklistInstanceCard key={instance.id} instance={instance} assignees={assigneesOf?.(instance)} />
        ))
      )}
    </div>
  </div>
));
BoardColumn.displayName = 'BoardColumn';

interface ChecklistInstanceBoardProps {
  instances: ChecklistInstance[];
  /** Team views show whose run each card is. */
  assigneesOf?: (instance: ChecklistInstance) => string;
}

export const ChecklistInstanceBoard = ({ instances, assigneesOf }: ChecklistInstanceBoardProps) => {
  const byStatus = useMemo(() => {
    const buckets: Record<BoardStatus, ChecklistInstance[]> = { due: [], overdue: [], completed: [], upcoming: [] };
    for (const instance of instances) {
      const view = getInstanceView(instance);
      const notOpenYet = !!view.opensOn && view.dueInDays === null && !view.isComplete;
      buckets[notOpenYet ? 'upcoming' : view.chipStatus].push(instance);
    }
    return buckets;
  }, [instances]);

  return (
    <div className={`grid grid-cols-1 ${byStatus.upcoming.length ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-6 lg:gap-4 items-start animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out motion-reduce:animate-none`}>
      {COLUMNS.map((col) => (
        <BoardColumn key={col.key} col={col} items={byStatus[col.key]} assigneesOf={assigneesOf} />
      ))}
      {byStatus.upcoming.length > 0 && <BoardColumn col={UPCOMING} items={byStatus.upcoming} assigneesOf={assigneesOf} />}
    </div>
  );
};
