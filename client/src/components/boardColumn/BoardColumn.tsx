import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';
import { BOARD_COLUMN_CLASS, BOARD_COLUMN_IDLE, BOARD_COLUMN_OVER } from './boardRow';

interface BoardColumnProps {
  nodeRef: (element: HTMLElement | null) => void;
  label: string;
  noun: string;
  count: number;
  overdueCount: number;
  icon?: ReactNode;
  isOver: boolean;
  fillsRow: boolean;
  children: ReactNode;
}

export const BoardColumn = ({ nodeRef, label, noun, count, overdueCount, icon, isOver, fillsRow, children }: BoardColumnProps) => (
  <section
    ref={nodeRef}
    aria-label={`${label}, ${count} ${noun}${count === 1 ? '' : 's'}${overdueCount ? `, ${overdueCount} overdue` : ''}`}
    className={cn(BOARD_COLUMN_CLASS, fillsRow && 'xl:min-w-0', isOver ? BOARD_COLUMN_OVER : BOARD_COLUMN_IDLE)}
  >
    <div className="flex items-center justify-between gap-2 px-2 py-2">
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <span aria-hidden="true" className="@max-[17rem]:hidden flex items-center justify-center size-7 rounded-lg bg-surface border border-border/70 text-text-secondary shrink-0">
            {icon}
          </span>
        )}
        <h3 className="t-card font-display font-bold text-text leading-tight">{label}</h3>
        <Badge variant="default" className="min-w-6 justify-center bg-primary-500/10 tabular-nums">{count}</Badge>
      </div>

      {overdueCount > 0 && (
        <Badge
          variant="destructive"
          title={`${overdueCount} of these ${overdueCount === 1 ? 'is' : 'are'} past its due date`}
          className="bg-danger/10 tabular-nums shrink-0"
        >
          <AlertTriangle size={12} strokeWidth={2.5} />
          {overdueCount}
        </Badge>
      )}
    </div>
    {children}
  </section>
);
