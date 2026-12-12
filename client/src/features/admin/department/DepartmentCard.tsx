import { memo } from 'react';
import { Link } from 'react-router';
import { Building2, CalendarOff, CircleOff, CirclePower, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeBandLabel, BadgeIconTile, CountUp, EntityCardActions, IdBadge, IdBadgeSkeleton, Skeleton, StatePill, badgeTone, formatWeekdays } from '../../../components';
import type { Department } from '../../../api/departments';
import type { ExplorerRow } from '../../../api/scores';
import { ScoreStrip, STAT_STRIP, StatBlock } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';

interface DepartmentCardProps {
  department: Department;
  storeLabel: string | null | undefined;
  activeCount: number | null | undefined;
  inactiveCount: number;
  headName: string | null | undefined;
  score: ExplorerRow | null | undefined;
  scoreWindow: { from: string; to: string; failed: boolean };
  isUpdating: boolean;
  isDeleting: boolean;
  onToggleActive: (department: Department) => void;
  onEdit: (department: Department) => void;
  onDelete?: (department: Department) => void;
}

export const DepartmentCard = memo(({
  department, storeLabel, activeCount, inactiveCount, headName, score, scoreWindow,
  isUpdating, isDeleting, onToggleActive, onEdit, onDelete,
}: DepartmentCardProps) => {
  const href = scoresHref('department', department.id, department.name, scoreWindow.from, scoreWindow.to);
  const tone = badgeTone(department.id);
  return (
    <IdBadge
      tone={tone}
      muted={!department.isActive}
      busy={isDeleting || isUpdating}
      band={storeLabel === undefined
        ? <Skeleton className="h-3 w-20" />
        : <BadgeBandLabel icon={<Store />} label={storeLabel ?? 'No store'} />}
      actions={
        <EntityCardActions
          onEdit={() => onEdit(department)}
          onDelete={onDelete ? () => onDelete(department) : undefined}
          isDeleting={isDeleting}
          editLabel={`Edit ${department.name}`}
          deleteLabel={`Delete ${department.name}`}
          extraItems={[{ label: department.isActive ? 'Deactivate' : 'Activate', icon: department.isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(department) }]}
        />
      }
      leadShape="square"
      lead={<BadgeIconTile icon={Building2} tone={tone} />}
      aside={!department.isActive && <StatePill tone="off" label="Inactive" />}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="min-w-0">
          <Link
            viewTransition
            to={href}
            title={department.name}
            className={cn(
              'block t-card font-display font-bold leading-snug line-clamp-2 break-words outline-none transition-colors duration-150 group-hover:text-primary-600 dark:group-hover:text-primary-400',
              'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/50',
              department.isActive ? 'text-text' : 'text-text-secondary',
            )}
          >
            {department.name}
          </Link>
        </h3>
        {!!department.weekOffDays?.length && (
          <p className="flex items-center gap-1.5 t-meta font-display text-text-muted" title="Weekly day off for this department">
            <CalendarOff className="size-3.5 shrink-0" aria-hidden />
            Off {formatWeekdays(department.weekOffDays)}
          </p>
        )}
      </div>

      <div className={STAT_STRIP}>
        <StatBlock
          tone="primary"
          label={activeCount === 1 ? 'Member' : 'Members'}
          value={typeof activeCount === 'number' ? <CountUp value={activeCount} fromZero /> : '-'}
          caption={inactiveCount > 0 ? `${inactiveCount} off` : null}
          loading={activeCount === undefined}
        />
        <StatBlock
          tone={headName ? 'success' : department.headOptional ? 'neutral' : 'warning'}
          label="Head"
          value={headName ?? (department.headOptional ? 'Not needed' : 'No head')}
          loading={headName === undefined}
        />
      </div>

      <div className="mt-auto">
        <ScoreStrip kind="department" id={department.id} name={department.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
      </div>
    </IdBadge>
  );
});
DepartmentCard.displayName = 'DepartmentCard';

export const DepartmentCardSkeleton = () => <IdBadgeSkeleton leadShape="square" />;
