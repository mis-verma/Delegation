import { memo } from 'react';
import { Link } from 'react-router';
import { Building2, CalendarOff, CircleOff, CirclePower, Crown, Network } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, EntityCardActions, Skeleton, StatePill, badgeTone, formatWeekdays } from '../../../components';
import type { Department } from '../../../api/departments';
import type { ExplorerRow } from '../../../api/scores';
import { avatarColorClass } from '../../../lib/avatarColors';
import { ScoreAction, ScoreDial } from '../directory/orgScores';
import { peopleText, type PeopleCount } from '../orgCounts';
import type { Face } from '../orgFaces';
import { ReportsTo } from '../../departments/ReportsTo';

interface DepartmentCardProps {
  department: Department;
  /** Its own name when it sits under its department, the full path when it stands alone. */
  title: string;
  /** Undefined while people load, null when they could not be loaded. */
  people: PeopleCount | null | undefined;
  /** Its working people, heads first; undefined while they load. */
  faces: Face[] | undefined;
  score: ExplorerRow | null | undefined;
  scoreWindow: { from: string; to: string; failed: boolean };
  busy: boolean;
  isDeleting: boolean;
  onToggleActive: (department: Department) => void;
  onEdit: (department: Department) => void;
  onDelete?: (department: Department) => void;
  /** Given where it can hold sub-departments. */
  onAddSub?: (department: Department) => void;
}

const HeadFact = ({ faces, department, className }: { faces: Face[]; department: Department; className?: string }) => {
  const head = faces.find((f) => f.isHead);
  if (!head) {
    if (department.reportsToId) return null;
    return department.headOptional ? <span className={className}>No head needed</span> : (
      <span className={cn('inline-flex items-center gap-1 font-medium text-warning', className)}>
        <Crown className="size-3 shrink-0" aria-hidden="true" />
        No head yet
      </span>
    );
  }
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)} title={`Head: ${head.name}`}>
      <Avatar name={head.name} src={head.src} size="xs" className={cn('max-sm:hidden', avatarColorClass(head.name))} />
      <Crown className="size-3 shrink-0 sm:hidden" aria-hidden="true" />
      <span className="sr-only">Head: </span>
      <span className="min-w-0 break-words sm:line-clamp-1">{head.name}</span>
    </span>
  );
};

/** One department inside its store. Tapping it opens its people; its ring opens the score page. */
export const DepartmentCard = memo(({
  department, title, people, faces, score, scoreWindow, busy, isDeleting, onToggleActive, onEdit, onDelete, onAddSub,
}: DepartmentCardProps) => {
  const scoreProps = { kind: 'department', id: department.id, name: department.name, row: score, ...scoreWindow } as const;
  return (
    <div
      className={cn(
        'group relative flex min-w-0 flex-col px-3 py-2.5 transition-colors duration-150 ease-out hover:bg-surface-hover/60 sm:gap-2 sm:rounded-2xl sm:border sm:border-transparent sm:bg-surface sm:shadow-card sm:p-3 sm:hover:border-primary-300 sm:dark:hover:border-primary-500/50',
        busy && 'pointer-events-none opacity-60',
      )}
    >
      <div className="flex min-w-0 items-center gap-3 sm:items-start sm:gap-2.5">
        <span
          aria-hidden="true"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg text-white sm:size-10 sm:rounded-xl', department.isActive ? badgeTone(department.id).solid : 'bg-solid-muted')}
        >
          <Building2 className="size-4 sm:size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h4 className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              viewTransition
              to={`?${new URLSearchParams({ tab: 'users', dept: department.id, status: 'active' }).toString()}`}
              className={cn(
                'min-w-0 line-clamp-2 break-words t-card font-display font-bold leading-snug outline-none sm:text-sm sm:leading-snug transition-colors duration-150 group-hover:text-primary-600 dark:group-hover:text-primary-400',
                'after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500/50',
                department.isActive ? 'text-text' : 'text-text-secondary',
              )}
            >
              {title}
            </Link>
            {!department.isActive && <StatePill tone="off" label="Inactive" />}
          </h4>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 t-meta text-text-muted">
            {people === undefined
              ? <Skeleton className="h-3 w-28" />
              : <span>{people ? peopleText(people) : 'Count not loaded'}</span>}
            {faces && <HeadFact faces={faces} department={department} className="sm:hidden" />}
            <ReportsTo id={department.reportsToId} />
            {!!department.weekOffDays?.length && (
              <span className="inline-flex items-center gap-1" title="Weekly day off for this department">
                <CalendarOff className="size-3 shrink-0" aria-hidden="true" />
                Off {formatWeekdays(department.weekOffDays)}
              </span>
            )}
          </div>
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-1 sm:-mr-2 sm:-mt-1.5">
          {!department.reportsToId && <span className="sm:hidden"><ScoreDial {...scoreProps} /></span>}
          <EntityCardActions
            onEdit={() => onEdit(department)}
            onDelete={onDelete ? () => onDelete(department) : undefined}
            isDeleting={isDeleting}
            name={department.name}
        noun="department"
            extraItems={[...(onAddSub ? [{ label: 'Add sub-department', icon: Network, onClick: () => onAddSub(department) }] : []), { label: department.isActive ? 'Deactivate' : 'Activate', icon: department.isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(department) }]}
          />
        </div>
      </div>
      <div className="mt-auto flex min-h-8 min-w-0 items-center gap-2 border-t border-border/50 pt-1.5 t-meta text-text-muted max-sm:hidden">
        {faces && <HeadFact faces={faces} department={department} />}
        {!department.reportsToId && <ScoreAction {...scoreProps} className="-mr-2 ml-auto h-8 shrink-0 rounded-md px-2 pointer-coarse:h-11" />}
      </div>
    </div>
  );
});
DepartmentCard.displayName = 'DepartmentCard';
