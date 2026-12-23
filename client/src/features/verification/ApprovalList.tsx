import { memo } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, InlineError, PANEL_CLASS, Skeleton } from '../../components';
import { ApprovalRow } from './ApprovalRow';
import type { ChecklistSection } from './checklistSections';

const SKELETON_ROWS = ['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5', 'w-1/2'];

export const ApprovalListSkeleton = () => (
  <div className={cn(PANEL_CLASS, 'overflow-hidden')} role="status" aria-label="Loading checklists">
    <div className="flex min-h-12 items-center px-3 sm:px-4"><Skeleton className="h-4 w-32" /></div>
    {SKELETON_ROWS.map((width, i) => (
      <div key={i} className="flex items-center gap-3 border-t border-border/50 px-3 py-2.5 sm:px-4">
        <Skeleton className="size-11 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className={cn('h-4', width)} />
          <Skeleton className="h-3 w-1/3" />
        </div>
        <Skeleton className="size-9 rounded-xl pointer-coarse:size-11" />
      </div>
    ))}
  </div>
);

interface SectionHeaderProps {
  section: ChecklistSection;
  open: boolean;
  busy: boolean;
  onToggle: (key: string) => void;
  onApproveClean: (section: ChecklistSection) => void;
}

const SectionHeader = ({ section, open, busy, onToggle, onApproveClean }: SectionHeaderProps) => {
  const { key, label, detail, rows, cleanIds } = section;
  return (
    <div className="flex items-center gap-2 pr-2 sm:pr-3">
      <h3 className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onToggle(key)}
          aria-expanded={open}
          className="flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-2 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 sm:pl-4 [-webkit-tap-highlight-color:transparent]"
        >
          <span className="min-w-0 truncate t-card font-display font-bold text-text">{label}</span>
          {detail && <span className="shrink-0 t-meta font-medium text-text-muted max-[359px]:hidden">{detail}</span>}
          <span className="shrink-0 rounded-full bg-surface-hover px-2 t-meta font-display font-semibold tabular-nums text-text-secondary">
            {rows.length}<span className="sr-only"> waiting</span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 text-text-muted transition-transform duration-150 ease-out motion-reduce:transition-none', !open && '-rotate-90')} />
        </button>
      </h3>
      {cleanIds.length > 0 && (
        <Button
          size="sm"
          variant="ghost"
          className="shrink-0 text-success hover:bg-success/10 hover:text-success pointer-coarse:h-11"
          disabled={busy}
          onClick={() => onApproveClean(section)}
          aria-label={`Approve ${cleanIds.length} with no issues from ${[label, detail].filter(Boolean).join(', ')}`}
        >
          Approve {cleanIds.length} ready
        </Button>
      )}
    </div>
  );
};

interface ApprovalListProps {
  sections: ChecklistSection[];
  collapsed: ReadonlySet<string>;
  leavingIds: ReadonlySet<string>;
  activeId: string | null;
  /** Rows under a day heading name their department and store; rows under a department heading name their day. */
  groupedByDay: boolean;
  /** Off for a department head, whose runs all come from their own department and carry no other stage. */
  acrossDepartments: boolean;
  busy: boolean;
  isPending: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  remaining: number;
  hasMore: boolean;
  isFetchingMore: boolean;
  onLoadMore: () => void;
  onToggleSection: (key: string) => void;
  onApproveClean: (section: ChecklistSection) => void;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
}

/** Runs waiting for approval, one card per day or department. PC, department heads and Admin all use this list. */
export const ApprovalList = memo(function ApprovalList({
  sections, collapsed, leavingIds, activeId, groupedByDay, acrossDepartments, busy, isPending, loadFailed, onRetry, remaining, hasMore, isFetchingMore, onLoadMore, onToggleSection, onApproveClean, onOpen, onApprove, onSendBack,
}: ApprovalListProps) {
  if (isPending) return <ApprovalListSkeleton />;
  if (loadFailed) return <InlineError message="We couldn't load the checklists waiting for review. Check your connection and try again." onRetry={onRetry} />;
  return (
    <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
      {sections.map((section) => {
        const open = !collapsed.has(section.key);
        return (
          <section key={section.key} aria-label={[section.label, section.detail].filter(Boolean).join(', ')} className={cn(PANEL_CLASS, 'min-w-0 overflow-hidden')}>
            <SectionHeader section={section} open={open} busy={busy} onToggle={onToggleSection} onApproveClean={onApproveClean} />
            {open && (
              <ul className="flex flex-col">
                {section.rows.map((row) => (
                  <ApprovalRow
                    key={row.id}
                    row={row}
                    active={row.id === activeId}
                    leaving={leavingIds.has(row.id)}
                    showDepartment={groupedByDay && acrossDepartments}
                    showStore={groupedByDay}
                    showPeriod={!groupedByDay}
                    showStage={acrossDepartments}
                    onOpen={onOpen}
                    onApprove={onApprove}
                    onSendBack={onSendBack}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {hasMore && (
        <div className="flex flex-col items-center gap-1.5">
          <Button variant="outline" size="sm" isLoading={isFetchingMore} onClick={onLoadMore} className="pointer-coarse:h-11">
            Load more ({remaining} remaining)
          </Button>
          <p className="text-center t-meta font-display text-text-muted">Sorting and filters work on the checklists loaded so far.</p>
        </div>
      )}
    </div>
  );
});
