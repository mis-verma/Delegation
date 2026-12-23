import { memo } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, InlineError, Skeleton } from '../../components';
import { ApprovalCard } from './ApprovalCard';
import { CARD_GRID, SECTION_BOX } from './cardGrid';
import { ShowRest } from './ShowRest';
import type { ChecklistSection } from './checklistSections';
import type { ShownSection } from './useChecklistSections';

const SKELETON_TITLES = ['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5', 'w-1/2', 'w-2/3', 'w-3/5', 'w-1/2', 'w-2/5'];

export const ApprovalListSkeleton = () => (
  <div className={SECTION_BOX} role="status" aria-label="Loading checklists">
    <div className="flex min-h-12 items-center px-3 md:px-0"><Skeleton className="h-4 w-32" /></div>
    <div className={CARD_GRID}>
      {SKELETON_TITLES.map((width, i) => (
        <div key={i} className="flex items-center gap-3 border-t border-border/50 p-3 md:h-36 md:items-start md:rounded-2xl md:border md:bg-surface">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className={cn('h-4', width)} />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

interface SectionHeaderProps {
  section: ShownSection;
  busy: boolean;
  onToggle: (key: string) => void;
  onApproveClean: (section: ChecklistSection) => void;
}

const SectionHeader = ({ section, busy, onToggle, onApproveClean }: SectionHeaderProps) => {
  const { key, label, detail, rows, cleanIds, open } = section;
  return (
    <div className="flex items-center gap-2 max-md:pr-2">
      <h3 className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onToggle(key)}
          aria-expanded={open}
          className="flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg text-left outline-none max-md:pl-3 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]"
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
  sections: ShownSection[];
  leavingIds: ReadonlySet<string>;
  activeId: string | null;
  /** Runs under a day heading name their department and store; runs under a department heading name their day. */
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
  onShowSection: (key: string) => void;
  onApproveClean: (section: ChecklistSection) => void;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
}

/** Runs waiting for approval, grouped by day or department. PC, department heads and Admin all use this list. */
export const ApprovalList = memo(function ApprovalList({
  sections, leavingIds, activeId, groupedByDay, acrossDepartments, busy, isPending, loadFailed, onRetry, remaining, hasMore, isFetchingMore, onLoadMore, onToggleSection, onShowSection, onApproveClean, onOpen, onApprove, onSendBack,
}: ApprovalListProps) {
  if (isPending) return <ApprovalListSkeleton />;
  if (loadFailed) return <InlineError message="We couldn't load the checklists waiting for review. Check your connection and try again." onRetry={onRetry} />;
  return (
    <div className="flex min-w-0 flex-col gap-3 md:gap-4">
      {sections.map((section) => {
        const { key, label, detail, open, shown, rows } = section;
        return (
          <section key={key} aria-label={[label, detail].filter(Boolean).join(', ')} className={SECTION_BOX}>
            <SectionHeader section={section} busy={busy} onToggle={onToggleSection} onApproveClean={onApproveClean} />
            {open && (
              <ul className={CARD_GRID}>
                {shown.map((row) => (
                  <ApprovalCard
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
            {open && <ShowRest hidden={rows.length - shown.length} onShow={() => onShowSection(key)} />}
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
