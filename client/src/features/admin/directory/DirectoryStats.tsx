import { memo, useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { Building2, Radio, Store, UserRoundX, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CountUp, Skeleton } from '../../../components';
import { STAT_FIGURE } from '../../../components/statSurface';
import { useDepartmentsQuery, usePresenceQuery, useUsersQuery } from '../hook';
import { useStoresQuery } from '../../tickets/hook';
import { useLeaveQuery } from '../../leave/hook';
import { useOrgToday } from '../../checklist/useOrgToday';
import { buildOrgSnapshot, type OrgSnapshot } from './orgSnapshot';

interface TileSchema {
  key: string;
  label: string;
  /** Label for tiles too narrow for the full one. */
  short: string;
  to: string;
  icon: LucideIcon;
  /** Solid fill for the icon's square. */
  tile: string;
  /** The tile's own tint. */
  surface: string;
  /** A count above zero turns the figure red. */
  alertWhenAny?: boolean;
  total: (s: OrgSnapshot) => number | null;
  /** The one thing worth knowing beside the figure. */
  note: (s: OrgSnapshot) => string;
}

const href = (tab: string, filters: Record<string, string> = {}): string => `?${new URLSearchParams({ tab, ...filters }).toString()}`;

const listed = (parts: readonly [count: number | null, what: string][], none: string): string =>
  parts.flatMap(([count, what]) => (count ? [`${count} ${what}`] : [])).join(', ') || none;

const TILES: readonly TileSchema[] = [
  {
    key: 'people',
    label: 'People',
    short: 'People',
    to: href('users', { status: 'active' }),
    icon: Users,
    tile: 'bg-primary-600',
    surface: 'border-primary-500/20 bg-primary-500/8 hover:border-primary-500/45',
    total: (s) => s.counts.activePeople,
    note: (s) => listed([[s.onLeave, 'on leave']], 'No one on leave'),
  },
  {
    key: 'online',
    label: 'Online now',
    short: 'Online',
    to: href('online'),
    icon: Radio,
    tile: 'bg-success',
    surface: 'border-success/20 bg-success/8 hover:border-success/45',
    total: (s) => s.online,
    note: (s) => `of ${s.counts.activePeople} people`,
  },
  {
    key: 'departments',
    label: 'Departments',
    short: 'Depts',
    to: href('departments', { status: 'active' }),
    icon: Building2,
    tile: 'bg-vivid-sky',
    surface: 'border-vivid-sky/20 bg-vivid-sky/8 hover:border-vivid-sky/45',
    total: (s) => s.counts.activeDepartments,
    note: (s) => (s.counts.activeStores === 1 ? 'in 1 store' : `across ${s.counts.activeStores} stores`),
  },
  {
    key: 'stores',
    label: 'Stores',
    short: 'Stores',
    to: href('stores', { status: 'active' }),
    icon: Store,
    tile: 'bg-gold-deep',
    surface: 'border-gold-deep/20 bg-gold/12 hover:border-gold-deep/45',
    total: (s) => s.counts.activeStores,
    note: (s) => (s.counts.inactiveStores > 0 ? `${s.counts.inactiveStores} closed` : 'all open'),
  },
  {
    key: 'toPlace',
    label: 'Needs placing',
    short: 'To place',
    to: href('users', { status: 'active' }),
    icon: UserRoundX,
    tile: 'bg-danger',
    surface: 'border-danger/20 bg-danger/8 hover:border-danger/45',
    alertWhenAny: true,
    total: (s) => s.counts.unplaced,
    note: (s) => listed([[s.counts.noStore, 'no store'], [s.counts.noDepartment, 'no dept']], 'Everyone is placed'),
  },
];

const QUIET = { tile: 'bg-text-light', surface: 'border-border bg-surface hover:border-border-hover' };

interface StatTileProps {
  schema: TileSchema;
  snapshot: OrgSnapshot;
  loading: boolean;
  index: number;
}

const StatTile = memo(({ schema, snapshot, loading, index }: StatTileProps) => {
  const total = schema.total(snapshot);
  const Icon = schema.icon;
  const alert = !!schema.alertWhenAny && !loading && (total ?? 0) > 0;
  // An alert tile with nothing to flag goes quiet instead of shouting red at zero.
  const look = schema.alertWhenAny && !alert ? QUIET : schema;
  return (
    <Link
      to={schema.to}
      replace
      aria-label={`${schema.label}${total === null ? '' : `, ${total}`}`}
      style={{ '--stat-delay': `${index * 60}ms` } as CSSProperties}
      className={cn(
        // Narrow screens stack icon, number and a short label; from lg up they sit side by side with a note.
        'stat-rise flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center outline-none transition-[border-color,scale] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/50',
        'lg:flex-row lg:gap-3 lg:rounded-2xl lg:p-3 lg:text-left',
        look.surface,
      )}
    >
      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg text-white lg:size-10 lg:rounded-xl', look.tile)} aria-hidden="true">
        <Icon className="size-4 lg:size-5" />
      </span>
      {loading ? (
        <Skeleton className="h-9 w-12 lg:w-20" />
      ) : (
        <span className="flex min-w-0 max-w-full flex-col-reverse lg:flex-1 lg:flex-col">
          <span className="min-w-0 truncate t-meta font-display font-semibold text-text-secondary">
            <span className="lg:hidden">{schema.short}</span>
            <span className="max-lg:hidden">{schema.label}</span>
          </span>
          <span className="flex min-w-0 items-baseline justify-center gap-2 lg:justify-start">
            <span className={cn('t-stat', STAT_FIGURE, alert ? 'text-danger' : 'text-text')}>
              {total === null ? '-' : <CountUp value={total} fromZero />}
            </span>
            <span className="hidden min-w-0 truncate t-meta text-text-muted @6xl:block">{schema.note(snapshot)}</span>
          </span>
        </span>
      )}
    </Link>
  );
});
StatTile.displayName = 'StatTile';

export const DirectoryStats = () => {
  const users = useUsersQuery();
  const departments = useDepartmentsQuery();
  const stores = useStoresQuery();
  const presence = usePresenceQuery();
  const leave = useLeaveQuery();
  const today = useOrgToday();

  const snapshot = useMemo(
    () => buildOrgSnapshot(users.data, departments.data, stores.data, presence.data, leave.data, today),
    [users.data, departments.data, stores.data, presence.data, leave.data, today],
  );
  const loading = users.isPending || departments.isPending || stores.isPending;

  return (
    <div aria-label="Overview" role="group" className="@container w-full">
      <div className="grid grid-cols-5 gap-1.5 lg:gap-3">
        {TILES.map((schema, index) => (
          <StatTile key={schema.key} schema={schema} snapshot={snapshot} loading={loading} index={index} />
        ))}
      </div>
    </div>
  );
};
