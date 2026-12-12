import { memo } from 'react';
import { Link } from 'react-router';
import { CalendarOff, CircleOff, CirclePower, Hash, MapPin, Store as StoreIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeBandLabel, BadgeIconTile, CountUp, EntityCardActions, IdBadge, IdBadgeSkeleton, StatePill, badgeTone, formatWeekdays } from '../../../components';
import type { Store } from '../../../api/stores';
import type { ExplorerRow } from '../../../api/scores';
import { ScoreStrip, STAT_STRIP, StatBlock } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';

interface StoreCardProps {
  store: Store;
  activeCount: number | null | undefined;
  inactiveCount: number;
  departmentCount: number | undefined;
  score: ExplorerRow | null | undefined;
  scoreWindow: { from: string; to: string; failed: boolean };
  isUpdating: boolean;
  isDeleting: boolean;
  onToggleActive: (store: Store) => void;
  onEdit: (store: Store) => void;
  onDelete?: (store: Store) => void;
}

export const StoreCard = memo(({
  store, activeCount, inactiveCount, departmentCount, score, scoreWindow,
  isUpdating, isDeleting, onToggleActive, onEdit, onDelete,
}: StoreCardProps) => {
  const href = scoresHref('store', store.id, store.name, scoreWindow.from, scoreWindow.to);
  const tone = badgeTone(store.id);
  return (
    <IdBadge
      tone={tone}
      muted={!store.isActive}
      busy={isDeleting || isUpdating}
      band={store.code && <BadgeBandLabel icon={<Hash />} label={store.code} title={`Store code ${store.code}`} />}
      actions={
        <EntityCardActions
          onEdit={() => onEdit(store)}
          onDelete={onDelete ? () => onDelete(store) : undefined}
          isDeleting={isDeleting}
          editLabel={`Edit ${store.name}`}
          deleteLabel={`Delete ${store.name}`}
          extraItems={[{ label: store.isActive ? 'Deactivate' : 'Activate', icon: store.isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(store) }]}
        />
      }
      leadShape="square"
      lead={<BadgeIconTile icon={StoreIcon} tone={tone} />}
      aside={!store.isActive && <StatePill tone="off" label="Inactive" />}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="min-w-0">
          <Link
            viewTransition
            to={href}
            title={store.name}
            className={cn(
              'block t-card font-display font-bold leading-snug line-clamp-2 break-words outline-none transition-colors duration-150 group-hover:text-primary-600 dark:group-hover:text-primary-400',
              'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/50',
              store.isActive ? 'text-text' : 'text-text-secondary',
            )}
          >
            {store.name}
          </Link>
        </h3>
        <p className={cn('flex min-w-0 items-center gap-1.5 t-meta font-display', store.address ? 'text-text-muted' : 'text-text-light')} title={store.address || undefined}>
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{store.address || 'No address'}</span>
        </p>
        {!!store.weekOffDays?.length && (
          <p className="flex items-center gap-1.5 t-meta font-display text-text-muted" title="Weekly day off for this store">
            <CalendarOff className="size-3.5 shrink-0" aria-hidden />
            Off {formatWeekdays(store.weekOffDays)}
          </p>
        )}
      </div>

      <div className={STAT_STRIP}>
        <StatBlock
          tone="coral"
          label="Staff"
          value={typeof activeCount === 'number' ? <CountUp value={activeCount} fromZero /> : '-'}
          caption={inactiveCount > 0 ? `${inactiveCount} off` : null}
          loading={activeCount === undefined}
        />
        <StatBlock
          tone="primary"
          label={departmentCount === 1 ? 'Department' : 'Departments'}
          value={typeof departmentCount === 'number' ? <CountUp value={departmentCount} fromZero /> : '-'}
          loading={departmentCount === undefined}
        />
      </div>

      <div className="mt-auto">
        <ScoreStrip kind="store" id={store.id} name={store.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
      </div>
    </IdBadge>
  );
});
StoreCard.displayName = 'StoreCard';

export const StoreCardSkeleton = () => <IdBadgeSkeleton leadShape="square" />;
