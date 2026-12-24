import { memo } from 'react';
import { Link } from 'react-router';
import { CalendarOff, ChevronRight, CircleOff, CirclePower, Hash, MapPin, Store as StoreIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AvatarStack, BadgeBandLabel, BadgeIconTile, CountUp, EntityCardActions, IdBadge, IdBadgeSkeleton, StatePill, MUTED_TONE, badgeTone, formatWeekdays } from '../../../components';
import type { Department } from '../../../api/departments';
import type { Store } from '../../../api/stores';
import type { ExplorerRow } from '../../../api/scores';
import type { Face } from '../orgFaces';
import { ScoreStrip, STAT_STRIP, StatBlock } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';

interface StoreCardProps {
  store: Store;
  activeCount: number | null | undefined;
  inactiveCount: number;
  /** This store's departments, A-Z; undefined while they load. */
  departments: readonly Department[] | undefined;
  faces: Face[] | undefined;
  score: ExplorerRow | null | undefined;
  scoreWindow: { from: string; to: string; failed: boolean };
  isUpdating: boolean;
  isDeleting: boolean;
  onToggleActive: (store: Store) => void;
  onEdit: (store: Store) => void;
  onDelete?: (store: Store) => void;
}

const SHOWN_DEPARTMENTS = 4;

export const StoreCard = memo(({
  store, activeCount, inactiveCount, departments, faces, score, scoreWindow,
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
      aside={store.isActive ? faces && <AvatarStack people={faces} max={4} size="sm" className="-space-x-1" /> : <StatePill tone="off" label="Inactive" />}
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
          label={departments?.length === 1 ? 'Department' : 'Departments'}
          value={departments && <CountUp value={departments.length} fromZero />}
          loading={!departments}
        />
      </div>

      <Link
        viewTransition
        to={`?${new URLSearchParams({ tab: 'departments', store: store.id }).toString()}`}
        className="group/depts relative z-10 -mx-2 flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 t-meta text-text-secondary outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/50"
        aria-label={`Open the departments in ${store.name}`}
      >
        <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {departments?.slice(0, SHOWN_DEPARTMENTS).map((d) => (
            <span key={d.id} className={cn('inline-flex min-h-6 max-w-full items-center rounded-md px-2 font-semibold', d.isActive ? badgeTone(d.id).band : MUTED_TONE.band)}>
              <span className="truncate">{d.shortName}</span>
            </span>
          ))}
          {!!departments && departments.length > SHOWN_DEPARTMENTS && <span className="inline-flex min-h-6 items-center font-semibold">+{departments.length - SHOWN_DEPARTMENTS}</span>}
          {departments ? departments.length === 0 && 'Add its first department' : 'Loading departments'}
        </span>
        <ChevronRight className="size-4 shrink-0 text-text-light transition-transform duration-150 group-hover/depts:translate-x-0.5" aria-hidden />
      </Link>

      <div className="mt-auto">
        <ScoreStrip kind="store" id={store.id} name={store.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
      </div>
    </IdBadge>
  );
});
StoreCard.displayName = 'StoreCard';

export const StoreCardSkeleton = () => <IdBadgeSkeleton leadShape="square" />;
