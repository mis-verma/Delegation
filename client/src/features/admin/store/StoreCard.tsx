import { memo } from 'react';
import { Link } from 'react-router';
import { Building2, CalendarOff, CircleOff, CirclePower, Hash, MapPin, Store as StoreIcon, UserCog, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  AvatarStack, BadgeIconTile, CardFact, CardFacts, CompactCard, CompactCardSkeleton, COMPACT_CARD_ACTION, COMPACT_CARD_TITLE,
  EntityCardActions, MUTED_TONE, StatePill, badgeTone, formatWeekdays,
} from '../../../components';
import type { Department } from '../../../api/departments';
import { departmentPath } from '../../departments/departmentOptions';
import type { Store } from '../../../api/stores';
import type { ExplorerRow } from '../../../api/scores';
import type { Face } from '../orgFaces';
import { ScoreAction, ScoreDial } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';

interface StoreCardProps {
  store: Store;
  activeCount: number | null | undefined;
  inactiveCount: number;
  /** This store's departments, A-Z; undefined while they load. */
  departments: readonly Department[] | undefined;
  faces: Face[] | undefined;
  managerName: string | undefined;
  score: ExplorerRow | null | undefined;
  scoreWindow: { from: string; to: string; failed: boolean };
  isUpdating: boolean;
  isDeleting: boolean;
  onToggleActive: (store: Store) => void;
  onEdit: (store: Store) => void;
  onDelete?: (store: Store) => void;
}

const tabHref = (tab: string, storeId: string) => `?${new URLSearchParams({ tab, store: storeId }).toString()}`;

export const StoreCard = memo(({
  store, activeCount, inactiveCount, departments, faces, managerName, score, scoreWindow,
  isUpdating, isDeleting, onToggleActive, onEdit, onDelete,
}: StoreCardProps) => {
  const staffText = typeof activeCount === 'number' ? `${activeCount} staff` : undefined;
  const departmentText = departments && `${departments.length} ${departments.length === 1 ? 'department' : 'departments'}`;
  return (
  <CompactCard
    small
    busy={isDeleting || isUpdating}
    lead={<BadgeIconTile icon={StoreIcon} tone={store.isActive ? badgeTone(store.id) : MUTED_TONE} size="md" />}
    title={
      <Link
        viewTransition
        to={scoresHref('store', store.id, store.name, scoreWindow.from, scoreWindow.to)}
        className={cn(COMPACT_CARD_TITLE, 'sm:text-sm sm:leading-snug group-hover:text-primary-600 dark:group-hover:text-primary-300', store.isActive ? 'text-text' : 'text-text-muted')}
      >
        {store.name}
      </Link>
    }
    tags={store.isActive ? faces && faces.length > 0 && <AvatarStack people={faces} max={4} size="xs" className="-space-x-1" /> : <StatePill tone="off" label="Inactive" />}
    phoneLine={[staffText, departmentText, !store.isActive && 'Inactive']}
    phoneAside={<ScoreDial kind="store" id={store.id} name={store.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />}
    menu={
      <EntityCardActions
        onEdit={() => onEdit(store)}
        onDelete={onDelete ? () => onDelete(store) : undefined}
        isDeleting={isDeleting}
        name={store.name}
        noun="store"
        extraItems={[
          { label: 'See its people', icon: Users, to: tabHref('users', store.id) },
          { label: 'See its departments', icon: Building2, to: tabHref('departments', store.id) },
          { label: store.isActive ? 'Deactivate' : 'Activate', icon: store.isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(store) },
        ]}
      />
    }
    footer={
      <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] divide-x divide-border">
        <ScoreAction kind="store" id={store.id} name={store.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
        <Link viewTransition to={tabHref('users', store.id)} className={COMPACT_CARD_ACTION} aria-label={`Open the people in ${store.name}`} title={inactiveCount > 0 ? `${inactiveCount} more deactivated` : undefined}>
          <span className="truncate tabular-nums">{staffText ?? 'Staff'}</span>
        </Link>
        <Link viewTransition to={tabHref('departments', store.id)} className={COMPACT_CARD_ACTION} aria-label={`Open the departments in ${store.name}`} title={departments?.map(departmentPath).join(', ') || undefined}>
          <span className="truncate tabular-nums">{departments ? `${departments.length} ${departments.length === 1 ? 'dept' : 'depts'}` : 'Depts'}</span>
        </Link>
      </div>
    }
  >
    <CardFacts>
      <CardFact wide icon={MapPin} name="Address" quiet={!store.address} title={store.address || undefined}>{store.address || 'No address'}</CardFact>
      <CardFact wide icon={UserCog} name="Store manager" quiet={!managerName} title={managerName}>{managerName ?? 'No store manager'}</CardFact>
      <CardFact icon={Hash} name="Store code" quiet={!store.code}>{store.code || 'No code'}</CardFact>
      <CardFact icon={CalendarOff} name="Weekly day off" quiet={!store.weekOffDays?.length}>{store.weekOffDays?.length ? `Off ${formatWeekdays(store.weekOffDays)}` : 'No day off'}</CardFact>
    </CardFacts>
  </CompactCard>
  );
});
StoreCard.displayName = 'StoreCard';

export const StoreCardSkeleton = () => <CompactCardSkeleton small square facts={4} />;
