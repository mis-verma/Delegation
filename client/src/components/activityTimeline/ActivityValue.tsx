import { Tag as TagIcon } from 'lucide-react';
import { StatusChip, type StatusChipStatus } from '../statusChip/StatusChip';
import { PriorityChip } from '../priorityChip/PriorityChip';
import { PRIORITY_MAP, STATUS_LABEL } from '../../features/tasks/taskDisplay';
import { PRIORITY_CONFIG } from '../../features/tickets/ticketDisplay';
import { BADGE_BASE, IconChip } from '../iconChip';
import { cn } from '../../lib/utils';
import { labelDotClass } from '../../lib/labelColors';
import type { AuditEntityType } from '../../api/auditLogs';

const EMPTY = '—';

const TASK_STATUS_CHIP: Record<string, StatusChipStatus> = {
  draft: 'open',
  todo: 'open',
  in_progress: 'in_progress',
  pending_approval: 'pending_approval',
  done: 'completed',
};

const TICKET_STATUS_CHIP: Record<string, StatusChipStatus> = {
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  PENDING_APPROVAL: 'pending_approval',
  CLOSED: 'closed',
  ON_HOLD: 'on_hold',
};

export const ActivityValue = ({
  entityType,
  field,
  raw,
  text,
  side,
}: {
  entityType: AuditEntityType;
  field: string;
  raw: unknown;
  text: string;
  side: 'before' | 'after';
}) => {
  const dim = side === 'before' ? 'opacity-60' : '';

  if (typeof raw === 'string' && field === 'status') {
    if (entityType === 'Ticket' && TICKET_STATUS_CHIP[raw]) {
      return <StatusChip status={TICKET_STATUS_CHIP[raw]} className={dim} />;
    }
    if (entityType === 'Task' && TASK_STATUS_CHIP[raw]) {
      return (
        <StatusChip
          status={TASK_STATUS_CHIP[raw]}
          label={STATUS_LABEL[raw as keyof typeof STATUS_LABEL]}
          className={dim}
        />
      );
    }
  }

  if (typeof raw === 'string' && field === 'priority') {
    const meta =
      entityType === 'Ticket'
        ? PRIORITY_CONFIG[raw as keyof typeof PRIORITY_CONFIG]
        : entityType === 'Task'
          ? PRIORITY_MAP[raw as keyof typeof PRIORITY_MAP]
          : undefined;
    if (meta) return <PriorityChip meta={meta} className={dim} />;
  }

  if (field === 'tagIds' && Array.isArray(raw) && text !== EMPTY) {
    return (
      <span className={`inline-flex flex-wrap items-center gap-1 ${dim}`}>
        {text.split(', ').map((name) => (
          <IconChip key={name} disc icon={TagIcon} tone={name.startsWith('+') || name.startsWith('#') ? 'bg-text-muted' : labelDotClass(name)} label={name} />
        ))}
      </span>
    );
  }

  if (text === EMPTY) {
    return <span className="t-meta font-display font-medium text-text-light italic">Empty</span>;
  }

  return (
    <span
      title={text}
      className={cn(BADGE_BASE, 'max-w-64 border-border/60 bg-surface', side === 'before' ? 'text-text-muted' : 'text-text')}
    >
      <span className="truncate">{text}</span>
    </span>
  );
};
