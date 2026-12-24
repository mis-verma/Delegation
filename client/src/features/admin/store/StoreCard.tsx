import { memo } from 'react';
import { Link } from 'react-router';
import { Building2, CalendarOff, CircleOff, CirclePower, Hash, MapPin, Store as StoreIcon, Users } from 'lucide-react';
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
import { ScoreDial, ScoreLine } from '../directory/orgScores';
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

const tabHref = (tab: string, storeId: string) => `?${new URLSearchParams({ tab, store: storeId }).toString()}`;

export const StoreCard = memo(({
  store, activeCount, inactiveCount, departments, faces, score, scoreWindow,
  isUpdating, isDeleting, onToggleActive, onEdit, onDelete,
}: StoreCardProps) => {
  const staffText = typeof activeCount === 'number' ? `${activeCount} staff` : undefined;
  const departmentText = departments && `${departments.length} ${departments.length === 1 ? 'department' : 'departments'}`;
  return (
  <CompactCard
    busy={isDeleting || isUpdating}
    lead={<BadgeIconTile icon={StoreIcon} tone={store.isActive ? badgeTone(store.id) : MUTED_TONE} size="md" />}
    title={
      <Link
        viewTransition
        to={scoresHref('store', store.id, store.name, scoreWindow.from, scoreWindow.to)}
        className={cn(COMPACT_CARD_TITLE, 'group-hover:text-primary-600 dark:group-hover:text-primary-300', store.isActive ? 'text-text' : 'text-text-muted')}
      >
        {store.name}
      </Link>
    }
    tags={store.isActive ? faces && faces.length > 0 && <AvatarStack people={faces} max={5} size="sm" className="-space-x-1" /> : <StatePill tone="off" label="Inactive" />}
    phoneLine={[staffText, departmentText, !store.isActive && 'Inactive']}
    phoneAside={<ScoreDial kind="store" id={store.id} name={store.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />}
    menu={
      <EntityCardActions
        onEdit={() => onEdit(store)}
        onDelete={onDelete ? () => onDelete(store) : undefined}
        isDeleting={isDeleting}
        editLabel={`Edit ${store.name}`}
        deleteLabel={`Delete ${store.name}`}
        extraItems={[
          { label: 'See its people', icon: Users, to: tabHref('users', store.id) },
          { label: 'See its departments', icon: Building2, to: tabHref('departments', store.id) },
          { label: store.isActive ? 'Deactivate' : 'Activate', icon: store.isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(store) },
        ]}
      />
    }
    footer={
      <div className="grid grid-cols-2 divide-x divide-border">
        <Link viewTransition to={tabHref('users', store.id)} className={COMPACT_CARD_ACTION} aria-label={`Open the people in ${store.name}`} title={inactiveCount > 0 ? `${inactiveCount} more deactivated` : undefined}>
          <Users aria-hidden />
          <span className="tabular-nums">{staffText ?? 'Staff'}</span>
        </Link>
        <Link viewTransition to={tabHref('departments', store.id)} className={COMPACT_CARD_ACTION} aria-label={`Open the departments in ${store.name}`} title={departments?.map(departmentPath).join(', ') || undefined}>
          <Building2 aria-hidden />
          <span className="truncate tabular-nums">{departmentText ?? 'Departments'}</span>
        </Link>
      </div>
    }
  >
    <CardFacts>
      <CardFact wide icon={MapPin} name="Address" quiet={!store.address} title={store.address || undefined}>{store.address || 'No address'}</CardFact>
      <CardFact icon={Hash} name="Store code" quiet={!store.code}>{store.code || 'No code'}</CardFact>
      <CardFact icon={CalendarOff} name="Weekly day off" quiet={!store.weekOffDays?.length}>{store.weekOffDays?.length ? `Off ${formatWeekdays(store.weekOffDays)}` : 'Open all week'}</CardFact>
    </CardFacts>
    <div className="mt-auto flex min-h-11 items-center">
      <ScoreLine kind="store" id={store.id} name={store.name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
    </div>
  </CompactCard>
  );
});
StoreCard.displayName = 'StoreCard';

export const StoreCardSkeleton = () => <CompactCardSkeleton square facts={3} />;
