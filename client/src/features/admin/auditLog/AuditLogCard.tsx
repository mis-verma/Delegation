import { memo, useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip, PriorityChip, StatusChip } from '../../../components';
import type { AuditIdResolvers } from './auditLogDisplay';
import type { AuditLog, AuditSource } from '../../../api/auditLogs';
import { AuditLogDiff, DiffChange, FactPill } from './AuditLogDiff';
import { ActionDot, AuditSentence, AuditTime } from './AuditEntryParts';
import { useAuditEntry } from './useAuditEntry';

const INLINE_CHANGES = 2;

const SOURCE_TITLE: Partial<Record<AuditSource, string>> = {
  SYSTEM: 'Made by a scheduled job, not a person',
  WHATSAPP: 'Made through WhatsApp',
  MCP: 'Made by Claude through MCP',
};

/** Card view: one card per change in a grid, headed by what happened and when. */
export const AuditLogCard = memo(({ log, resolvers }: { log: AuditLog; resolvers?: AuditIdResolvers }) => {
  const [expanded, setExpanded] = useState(false);
  const entry = useAuditEntry(log, resolvers);
  const { rows, facts, entity, action, status, priority, source, showSource, isDelete, isOneSided, isChangeKind } = entry;

  const inline = isChangeKind ? rows.length > 0 && rows.slice(0, INLINE_CHANGES) : null;
  const hiddenCount = isChangeKind ? rows.length - INLINE_CHANGES : rows.length - facts.length;
  const canExpand = hiddenCount > 0;
  const EntityIcon = entity.icon;

  return (
    <li className="flex">
      <article className="flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface transition-colors duration-200 hover:border-border-hover">
        <header className="flex items-center gap-2 border-b border-border/50 bg-surface-hover/50 px-3 py-2 sm:px-4">
          <ActionDot entry={entry} size="sm" />
          <span className="t-card font-display font-bold text-text">{action.label}</span>
          <span className="flex min-w-0 items-center gap-1 t-meta font-display text-text-muted">
            <EntityIcon size={14} strokeWidth={2.25} aria-hidden className="shrink-0" />
            <span className="truncate">{entity.label}</span>
          </span>
          <span className="ml-auto"><AuditTime log={log} entry={entry} /></span>
        </header>

        <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
          <AuditSentence log={log} entry={entry} />

          {(showSource || status || priority) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {showSource && source && log.source && <IconChip icon={source.icon} label={source.label} tone={source.tone} title={SOURCE_TITLE[log.source as AuditSource]} />}
              {status && <StatusChip status={status} />}
              {priority && <PriorityChip meta={priority} />}
            </div>
          )}

          {isDelete && (
            <div className="flex flex-wrap items-center gap-1.5">
              <IconChip icon={Trash2} tone="bg-danger" label="Removed for good" labelClassName="text-danger" />
            </div>
          )}

          {!expanded && isOneSided && facts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {facts.map((fact) => <FactPill key={fact.key} fact={fact} />)}
            </div>
          )}

          {!expanded && inline && (
            <div className="flex flex-col items-start gap-1.5">
              {inline.map((row) => <DiffChange key={row.key} row={row} />)}
            </div>
          )}

          {isChangeKind && rows.length === 0 && log.action === 'UPDATE' && (
            <p className="t-meta font-medium text-text-muted">No field changes were recorded for this entry.</p>
          )}

          {expanded && <AuditLogDiff rows={rows} />}
        </div>

        {canExpand && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 border-t border-border/50 t-meta font-display font-bold text-primary-700 outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 sm:min-h-9 dark:text-primary-300"
          >
            {expanded ? 'Show fewer' : `Show all ${rows.length} ${rows.length === 1 ? 'detail' : 'details'}`}
            <ChevronDown size={16} strokeWidth={2.5} aria-hidden className={cn('transition-transform duration-200 motion-reduce:transition-none', expanded && 'rotate-180')} />
          </button>
        )}
      </article>
    </li>
  );
});
AuditLogCard.displayName = 'AuditLogCard';
