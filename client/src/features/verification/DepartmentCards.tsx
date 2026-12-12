import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, InlineError, Skeleton } from '../../components';
import { avatarColorClass } from '../../lib/avatarColors';
import { getInitials } from '../../lib/getInitials';
import { groupByDepartment, issueLabel, scoreOf, timeAgo, type DepartmentGroup } from './departmentGroups';
import { ChecklistSectionHeader } from './ChecklistSectionHeader';
import type { ChecklistSection } from './checklistSections';
import type { ChecklistRow } from './verificationModel';

const BADGE_TONE: Record<'clean' | 'issue', string> = {
  clean: 'bg-success/15 text-success',
  issue: 'bg-alert text-white',
};

const SCORE_TONE: Record<'clean' | 'issue', string> = {
  clean: 'text-success',
  issue: 'text-danger',
};

const toneOf = (clean: boolean) => (clean ? 'clean' : 'issue');

interface DepartmentCardsProps {
  rows: ChecklistRow[];
  byDate: boolean;
  sections: ChecklistSection[];
  collapsed: ReadonlySet<string>;
  onToggleSection: (key: string) => void;
  onApproveClean: (section: ChecklistSection) => void;
  now: number;
  isPending: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  hasMore: boolean;
  remaining: number;
  isFetchingMore: boolean;
  onLoadMore: () => void;
  busy: boolean;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onApproveGroup: (group: DepartmentGroup, section?: ChecklistSection) => void;
}

const PersonRow = ({ row, now, showDate, onOpen, onApprove }: { row: ChecklistRow; now: number; showDate: boolean; onOpen: (id: string) => void; onApprove: (id: string) => void }) => {
  const name = row.assigneeNames[0] ?? 'Unassigned';
  const issue = issueLabel(row.risk);
  const facts = [issue, (showDate || row.multiDay) && row.periodText, timeAgo(row.waitingSince, now)].filter(Boolean).join(' • ');
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button type="button" data-queue-row={row.id} onClick={() => onOpen(row.id)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40">
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full t-card font-display font-bold text-white', avatarColorClass(name))} aria-hidden="true">
          {getInitials(name).slice(0, 1)}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="t-card font-display font-semibold text-text line-clamp-1">{name}</span>
          <span className="t-meta text-text-secondary line-clamp-1">{row.instance.title}</span>
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className={cn('t-card font-display font-bold tabular-nums', SCORE_TONE[toneOf(row.risk.clean)])}>{Math.round(scoreOf(row.risk))}%</span>
            <span className="t-meta text-text-muted line-clamp-1">{facts}</span>
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Approve ${row.instance.title}`}
        onClick={() => onApprove(row.id)}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-success text-white outline-none transition-colors duration-150 ease-out hover:bg-success/90 focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] md:hidden"
      >
        <Check className="size-5" strokeWidth={2.75} aria-hidden="true" />
      </button>
    </li>
  );
};

type CardActions = Pick<DepartmentCardsProps, 'now' | 'busy' | 'onOpen' | 'onApprove' | 'onApproveGroup'>;

const DepartmentCard = ({ group, section, now, busy, onOpen, onApprove, onApproveGroup }: CardActions & { group: DepartmentGroup; section?: ChecklistSection }) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? group.rows : group.rows.slice(0, 1);
  const hidden = group.rows.length - shown.length;
  const firstFlagged = group.rows.find((r) => !r.risk.clean) ?? group.rows[0];
  const tone = toneOf(group.clean);
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="flex min-h-14 cursor-pointer items-center justify-between gap-2 border-b border-border/60 px-4 py-3 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
      >
        <h3 className="min-w-0 t-card font-display line-clamp-1">
          <span className="font-bold text-text">{group.department}</span>
          {group.store && <span className="font-medium text-text-muted"> • {group.store}</span>}
        </h3>
        <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 t-meta font-display font-semibold tabular-nums', BADGE_TONE[tone])}>{group.rows.length} pending</span>
      </button>

      <ul className="flex flex-col divide-y divide-border/60">
        {shown.map((row) => <PersonRow key={row.id} row={row} now={now} showDate={!section} onOpen={onOpen} onApprove={onApprove} />)}
      </ul>

      {hidden > 0 && (
        <button type="button" onClick={() => setExpanded(true)} className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-border/60 px-4 py-2 text-left outline-none hover:bg-surface-hover/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-hover t-meta font-display font-bold text-text-secondary tabular-nums">+{hidden}</span>
          <span className="flex-1 t-meta font-display font-semibold text-text-secondary">{group.clean ? 'more checklists ready' : 'more checklists'}</span>
          <ChevronDown className="size-4 text-text-muted" aria-hidden="true" />
        </button>
      )}

      <div className="mt-auto border-t border-border/60 p-3">
        {group.clean ? (
          <Button className="w-full bg-success text-white hover:bg-success/90 hover:text-white pointer-coarse:h-11" disabled={busy} onClick={() => onApproveGroup(group, section)}>
            Approve {group.rows.length}
          </Button>
        ) : (
          <button type="button" onClick={() => onOpen(firstFlagged.id)} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-1 t-card font-display font-semibold text-primary-700 outline-none hover:text-primary-900 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300 dark:hover:text-primary-200 sm:min-h-9">
            View checklist
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
};

const CardSkeleton = () => (
  <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-4" aria-hidden>
    <Skeleton className="h-5 w-2/3" />
    <div className="flex items-center gap-3">
      <Skeleton className="size-9 rounded-full" />
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
    <Skeleton className="h-9 w-full rounded-lg" />
  </div>
);

const GRID = 'grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-3';

const DepartmentGrid = ({ rows, section, ...actions }: CardActions & { rows: ChecklistRow[]; section?: ChecklistSection }) => {
  const groups = useMemo(() => groupByDepartment(rows), [rows]);
  return (
    <div className={GRID}>
      {groups.map((group) => <DepartmentCard key={group.key} group={group} section={section} {...actions} />)}
    </div>
  );
};

export const DepartmentCards = ({
  rows, byDate, sections, collapsed, onToggleSection, onApproveClean, isPending, loadFailed, onRetry, hasMore, remaining, isFetchingMore, onLoadMore, ...actions
}: DepartmentCardsProps) => (
  <section aria-label={byDate ? 'Checklists by date' : 'Checklists by department'} className="flex min-w-0 flex-col gap-4">
    {loadFailed && <InlineError message="We couldn't load the checklists waiting for review. Check your connection and try again." onRetry={onRetry} />}
    {isPending && <div className={GRID} role="status" aria-label="Loading checklists"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>}
    {byDate && sections.length > 0 && (
      <div className="flex flex-col gap-6">
        {sections.map((section) => (
          <section key={section.key} aria-label={`${section.label}, ${section.detail}`} className="flex min-w-0 flex-col gap-3">
            <ChecklistSectionHeader
              section={section}
              open={!collapsed.has(section.key)}
              busy={actions.busy}
              onToggle={onToggleSection}
              onApproveClean={onApproveClean}
            />
            {!collapsed.has(section.key) && <DepartmentGrid rows={section.rows} section={section} {...actions} />}
          </section>
        ))}
      </div>
    )}
    {!byDate && rows.length > 0 && <DepartmentGrid rows={rows} {...actions} />}
    {!isPending && hasMore && (
      <div className="flex flex-col items-center gap-1.5">
        <Button variant="outline" size="sm" isLoading={isFetchingMore} onClick={onLoadMore} className="pointer-coarse:h-11">
          Load more ({remaining} remaining)
        </Button>
        <p className="t-meta font-display text-text-muted text-center">Sorting and filters work on the checklists loaded so far.</p>
      </div>
    )}
  </section>
);
