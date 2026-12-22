import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, InlineError, Skeleton } from '../../components';
import { WORK_CARD_TITLE_CLASS, WORK_META_CLASS, WORK_NUMBER_CLASS, WorkPill, workNumber, type WorkPillTone } from '../../components/workCard';
import { haptic } from '../../lib/haptics';
import { ROW_LINK } from './ChecklistQueueRow';
import { avatarColorClass } from '../../lib/avatarColors';
import { getInitials } from '../../lib/getInitials';
import { stageLabel } from '../checklist/approvalStage';
import { groupByDepartment, issueLabel, scoreOf, timeAgo, type DepartmentGroup } from './departmentGroups';
import { ChecklistSectionHeader } from './ChecklistSectionHeader';
import type { ChecklistSection } from './checklistSections';
import type { ChecklistRow } from './verificationModel';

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

const DAY = 86_400_000;
const waitTone = (ms: number): WorkPillTone => (ms >= 3 * DAY ? 'urgent' : ms >= DAY ? 'warning' : 'neutral');

const PersonRow = ({ row, now, showDate, onOpen, onApprove }: { row: ChecklistRow; now: number; showDate: boolean; onOpen: (id: string) => void; onApprove: (id: string) => void }) => {
  const name = row.assigneeNames[0] ?? 'Unassigned';
  const issue = issueLabel(row.risk);
  const stage = stageLabel(row.instance);
  const facts = [stage, (showDate || row.multiDay) && row.periodText, timeAgo(row.waitingSince, now)].filter(Boolean).join(' • ');
  return (
    <li className="flex items-center gap-3 py-3">
      <button type="button" data-queue-row={row.id} onClick={() => onOpen(row.id)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]">
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full t-card font-display font-bold text-white', avatarColorClass(name))} aria-hidden="true">
          {getInitials(name).slice(0, 1)}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="t-card font-display font-semibold leading-snug text-text line-clamp-2">{row.instance.title}</span>
          <span className={WORK_META_CLASS}>{[name, facts].filter(Boolean).join(' • ')}</span>
          <span className="flex flex-wrap items-center gap-1.5">
            <WorkPill label={`${Math.round(scoreOf(row.risk))}%`} tone={row.risk.clean ? 'success' : 'danger'} />
            {issue && <WorkPill label={issue} tone={row.risk.criticalFailed > 0 ? 'danger' : 'warning'} />}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Approve ${row.instance.title}`}
        onClick={() => { haptic('tap'); onApprove(row.id); }}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-success-strong text-white outline-none transition-all duration-200 ease-out hover:bg-success-strong/90 focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] md:hidden"
      >
        <Check className="size-5" strokeWidth={2.75} aria-hidden="true" />
      </button>
    </li>
  );
};

type CardActions = Pick<DepartmentCardsProps, 'now' | 'busy' | 'onOpen' | 'onApprove' | 'onApproveGroup'>;

const DepartmentCard = ({ group, index, section, now, busy, onOpen, onApprove, onApproveGroup }: CardActions & { group: DepartmentGroup; index: number; section?: ChecklistSection }) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? group.rows : group.rows.slice(0, 1);
  const hidden = group.rows.length - shown.length;
  const firstFlagged = group.rows.find((r) => !r.risk.clean) ?? group.rows[0];
  const critical = group.rows.some((r) => r.risk.criticalFailed > 0);
  const oldest = Math.min(...group.rows.map((r) => r.waitingSince));
  return (
    <article
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-2xl border bg-surface p-4 transition-colors duration-200 ease-out',
        critical ? 'border-danger/40 pointer-fine:hover:border-danger/60' : 'border-border/60 pointer-fine:hover:border-primary-500/40',
      )}
    >
      <button
        type="button"
        aria-expanded={group.rows.length > 1 ? expanded : undefined}
        onClick={() => (group.rows.length > 1 ? setExpanded((v) => !v) : onOpen(group.rows[0].id))}
        className="flex min-w-0 flex-col gap-2 rounded-lg text-left outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={WORK_NUMBER_CLASS}>{workNumber(index)}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            <WorkPill label={`Oldest ${timeAgo(oldest, now).replace(' ago', '')}`} tone={waitTone(now - oldest)} />
            <WorkPill label={`${group.rows.length} pending`} tone={group.clean ? 'success' : 'warning'} />
          </span>
        </span>
        <span className={WORK_CARD_TITLE_CLASS}>{group.department}</span>
        {group.store && <span className={WORK_META_CLASS}>{group.store}</span>}
      </button>

      <ul className="flex flex-col divide-y divide-border/50 border-t border-border/50">
        {shown.map((row) => <PersonRow key={row.id} row={row} now={now} showDate={!section} onOpen={onOpen} onApprove={onApprove} />)}
      </ul>

      {hidden > 0 && (
        <button type="button" onClick={() => setExpanded(true)} className={ROW_LINK}>
          <ChevronDown size={16} aria-hidden="true" />
          {group.clean ? `${hidden} more ready` : `${hidden} more ${hidden === 1 ? 'checklist' : 'checklists'}`}
        </button>
      )}

      <div className="mt-auto flex border-t border-border/50 pt-3 sm:justify-end">
        {group.clean ? (
          <Button
            className="h-11 w-full gap-1.5 bg-success-strong font-display text-white transition-all duration-200 ease-out hover:bg-success-strong/90 hover:text-white sm:w-auto"
            disabled={busy}
            onClick={() => { haptic('tap'); onApproveGroup(group, section); }}
          >
            <Check size={16} aria-hidden="true" />
            Approve {group.rows.length}
          </Button>
        ) : (
          <Button
            variant="outline"
            className="h-11 w-full gap-1.5 font-display transition-all duration-200 ease-out sm:w-auto"
            onClick={() => onOpen(firstFlagged.id)}
          >
            Check the flagged checklist
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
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

const GRID = 'grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3';

const DepartmentGrid = ({ rows, section, ...actions }: CardActions & { rows: ChecklistRow[]; section?: ChecklistSection }) => {
  const groups = useMemo(() => groupByDepartment(rows), [rows]);
  return (
    <div className={GRID}>
      {groups.map((group, index) => <DepartmentCard key={group.key} group={group} index={index} section={section} {...actions} />)}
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
