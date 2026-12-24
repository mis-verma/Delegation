import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { Avatar } from '../../../components';
import { actionVerb, formatClock, formatFullDateTime } from './auditLogDisplay';
import type { AuditLog } from '../../../api/auditLogs';
import type { AuditEntry } from './useAuditEntry';

const LINK_CLASS = 'font-semibold text-primary-700 dark:text-primary-300 hover:underline underline-offset-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';

/** "Harsh Verma updated Department 'Visual Merchandising'", with the name linking to the record when it still exists. */
export const AuditSentence = ({ log, entry, className }: { log: AuditLog; entry: AuditEntry; className?: string }) => (
  <div className={cn('min-w-0 break-words text-sm font-display leading-snug text-text-secondary', className)}>
    <span className="inline-flex max-w-full items-center gap-1.5 align-middle">
      <Avatar name={entry.actorName} size="xs" className="shadow-none" />
      <span className="truncate font-semibold text-text">{entry.actorName}</span>
    </span>{' '}
    {actionVerb(log.action)}{' '}
    <span className="font-medium text-text-muted">{entry.entity.label}</span>{' '}
    {entry.link ? (
      <Link to={entry.link} className={LINK_CLASS} title="Open it">{entry.shownName}</Link>
    ) : (
      <span className={cn('font-semibold text-text', entry.name.isId && 'font-mono t-meta text-text-muted')} title={log.entityId}>{entry.shownName}</span>
    )}
  </div>
);

export const AuditTime = ({ log, entry, showRelative = true }: { log: AuditLog; entry: AuditEntry; showRelative?: boolean }) => (
  <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap t-meta font-medium tabular-nums text-text-muted" title={formatFullDateTime(log.createdAt)}>
    <time dateTime={log.createdAt} className="font-semibold text-text-secondary">{formatClock(log.createdAt)}</time>
    {showRelative && entry.relative && (
      <span className="flex items-center gap-1.5 max-[399px]:hidden">
        <span aria-hidden>&middot;</span>
        <span>{entry.relative}</span>
      </span>
    )}
  </span>
);

export const ActionDot = ({ entry, size = 'md' }: { entry: AuditEntry; size?: 'sm' | 'md' }) => {
  const Icon = entry.action.icon;
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full text-white', size === 'sm' ? 'size-7' : 'size-8', entry.action.tone)}>
      <Icon size={size === 'sm' ? 13 : 14} strokeWidth={2.5} />
    </span>
  );
};
