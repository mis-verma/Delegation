import { memo, useMemo } from 'react';
import { Clock, AlarmClock, CalendarClock, CheckCircle2, Inbox } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { IconChip, EmptyState } from '../../../components';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { getInstanceView } from '../checklistDisplay';
import { photosOwed } from './fill/fillProgress';
import type { ChecklistInstance } from '../../../api/checklistInstances';

type BoardStatus = 'due' | 'overdue' | 'completed' | 'upcoming';

interface ColumnConfig {
  key: BoardStatus;
  label: string;
  icon: LucideIcon;
  tone: string;
  mobileOrder: string;
}

const COLUMNS: ColumnConfig[] = [
  { key: 'due', label: 'Due', icon: Clock, tone: 'bg-status-progress', mobileOrder: 'order-2' },
  { key: 'overdue', label: 'Overdue', icon: AlarmClock, tone: 'bg-alert', mobileOrder: 'order-1' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, tone: 'bg-success-strong', mobileOrder: 'order-4' },
];

// Runs that open on a later day (an early-opening weekly or monthly run) are not due yet, so they get their own column, shown only when there are some.
const UPCOMING: ColumnConfig = { key: 'upcoming', label: 'Opens later', icon: CalendarClock, tone: 'bg-coral-500', mobileOrder: 'order-3' };

interface BoardColumnProps {
  col: ColumnConfig;
  items: ChecklistInstance[];
  assigneesOf?: (instance: ChecklistInstance) => string;
  storeNameOf?: (instance: ChecklistInstance) => string | undefined;
}

const BoardColumn = memo(({ col, items, assigneesOf, storeNameOf }: BoardColumnProps) => (
  <div
    className={`${col.mobileOrder} lg:order-none flex-col gap-2.5 lg:gap-3 lg:rounded-2xl lg:border lg:border-border/60 lg:bg-surface-hover/40 lg:p-2.5 ${items.length === 0 ? 'hidden lg:flex' : 'flex'}`}
  >
    <div className="flex items-center justify-between gap-2 px-0.5 lg:px-2 lg:py-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-white ${col.tone}`} aria-hidden="true">
          <col.icon size={14} />
        </span>
        <h3 className="t-card truncate font-display font-bold text-text">{col.label}</h3>
      </div>

      <IconChip label={items.length} />
    </div>

    <div className="flex flex-col gap-2.5 lg:gap-3 lg:min-h-40">
      {items.length === 0 ? (
        <EmptyState size="compact" icon={Inbox} title="Nothing here" />
      ) : (
        items.map((instance) => (
          <ChecklistInstanceCard key={instance.id} instance={instance} assignees={assigneesOf?.(instance)} storeName={storeNameOf?.(instance)} />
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
  storeNameOf?: (instance: ChecklistInstance) => string | undefined;
}

export const ChecklistInstanceBoard = ({ instances, assigneesOf, storeNameOf }: ChecklistInstanceBoardProps) => {
  const byStatus = useMemo(() => {
    const buckets: Record<BoardStatus, ChecklistInstance[]> = { due: [], overdue: [], completed: [], upcoming: [] };
    for (const instance of instances) {
      const view = getInstanceView(instance);
      const notOpenYet = !!view.opensOn && view.dueInDays === null && !view.isComplete;
      // Answered but still owing photos: there is work left, so it stays with what is due.
      const status = view.chipStatus === 'completed' && photosOwed(instance) > 0 ? 'due' : view.chipStatus;
      buckets[notOpenYet ? 'upcoming' : status].push(instance);
    }
    return buckets;
  }, [instances]);

  return (
    <div className={`grid grid-cols-1 ${byStatus.upcoming.length ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-6 lg:gap-4 items-start animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out motion-reduce:animate-none`}>
      {COLUMNS.map((col) => (
        <BoardColumn key={col.key} col={col} items={byStatus[col.key]} assigneesOf={assigneesOf} storeNameOf={storeNameOf} />
      ))}
      {byStatus.upcoming.length > 0 && <BoardColumn col={UPCOMING} items={byStatus.upcoming} assigneesOf={assigneesOf} storeNameOf={storeNameOf} />}
    </div>
  );
};
