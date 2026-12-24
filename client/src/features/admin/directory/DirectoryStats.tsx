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
import { buildOrgSnapshot, type OrgSnapshot, type SnapshotRow } from './orgSnapshot';

type TileKey = 'people' | 'online' | 'departments' | 'stores' | 'toPlace';
type PartTone = 'neutral' | 'live';

interface Part {
  key: string;
  label: string;
  value: number | null;
  to: string;
  tone: PartTone;
}

interface TileSchema {
  label: string;
  /** Phone label, for tiles too narrow for the full one. */
  short?: string;
  to: string;
  icon: LucideIcon;
  /** Solid fill for the icon's square and the small bars. */
  tile: string;
  /** The tile's own tint. */
  surface: string;
  /** A count above zero turns the figure red. */
  alertWhenAny?: boolean;
  total: (s: OrgSnapshot) => number | null;
  parts: (s: OrgSnapshot) => Part[];
}

const href = (tab: string, filters: Record<string, string> = {}): string => `?${new URLSearchParams({ tab, ...filters }).toString()}`;

const rowParts = (rows: readonly SnapshotRow[], to: (row: SnapshotRow) => string, tone: PartTone = 'neutral'): Part[] =>
  rows.map((row) => ({ key: row.id, label: row.label, value: row.count, to: to(row), tone }));

const TILES: Record<TileKey, TileSchema> = {
  people: {
    label: 'People',
    to: href('users', { status: 'active' }),
    icon: Users,
    tile: 'bg-primary-600',
    surface: 'border-primary-500/20 bg-primary-500/8 hover:border-primary-500/45',
    total: (s) => s.counts.activePeople,
    parts: (s) => [
      { key: 'active', label: 'Active', value: s.counts.activePeople, to: href('users', { status: 'active' }), tone: 'neutral' },
      { key: 'inactive', label: 'Deactivated', value: s.counts.deactivated, to: href('users', { status: 'inactive' }), tone: 'neutral' },
      { key: 'leave', label: 'On leave', value: s.onLeave, to: '/leave', tone: 'neutral' },
    ],
  },
  online: {
    label: 'Online now',
    short: 'Online',
    to: href('online'),
    icon: Radio,
    tile: 'bg-success',
    surface: 'border-success/20 bg-success/8 hover:border-success/45',
    total: (s) => s.online,
    parts: (s) => rowParts(s.onlineByStore, (row) => href('online', { store: row.id }), 'live'),
  },
  departments: {
    label: 'Departments',
    short: 'Depts',
    to: href('departments', { status: 'active' }),
    icon: Building2,
    tile: 'bg-vivid-sky',
    surface: 'border-vivid-sky/20 bg-vivid-sky/8 hover:border-vivid-sky/45',
    total: (s) => s.counts.activeDepartments,
    parts: (s) => rowParts(s.departmentsByStore, (row) => href('departments', { status: 'active', ...(row.id && { store: row.id }) })),
  },
  stores: {
    label: 'Stores',
    to: href('stores', { status: 'active' }),
    icon: Store,
    tile: 'bg-gold-deep',
    surface: 'border-gold-deep/20 bg-gold/12 hover:border-gold-deep/45',
    total: (s) => s.counts.activeStores,
    parts: (s) => rowParts(s.storeHeadcounts, (row) => href('users', { store: row.id, status: 'active' })),
  },
  toPlace: {
    label: 'Needs placing',
    short: 'To place',
    to: href('users', { status: 'active' }),
    icon: UserRoundX,
    tile: 'bg-danger',
    surface: 'border-danger/20 bg-danger/8 hover:border-danger/45',
    alertWhenAny: true,
    total: (s) => s.counts.unplaced,
    parts: (s) => [
      { key: 'nostore', label: 'No store', value: s.counts.noStore, to: href('users', { status: 'active', nostore: '1' }), tone: 'neutral' },
      { key: 'nodept', label: 'No department', value: s.counts.noDepartment, to: href('users', { status: 'active', nodept: '1' }), tone: 'neutral' },
    ],
  },
};

const TILE_ORDER: readonly TileKey[] = ['people', 'online', 'departments', 'stores', 'toPlace'];

const QUIET = { tile: 'bg-text-light', surface: 'border-border bg-surface hover:border-border-hover' };

const ROW_CLASS = 'relative z-10 -mx-1.5 flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-md px-1.5 t-meta outline-none transition-colors duration-150 hover:bg-surface/70 focus-visible:ring-2 focus-visible:ring-primary-500/50 pointer-fine:min-h-7';

const COUNT_TONE: Record<PartTone, string> = {
  neutral: 'text-text',
  live: 'text-success',
};

const PartRow = ({ part, share, bar, loading }: { part: Part; share: number; bar: string; loading: boolean }) => (
  <Link to={part.to} replace className={ROW_CLASS}>
    <span className="flex min-w-0 items-center gap-1.5 text-text-muted">
      {part.tone === 'live' && <span className="live-dot size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />}
      <span className="min-w-0 truncate">{part.label}</span>
    </span>
    {loading || part.value === null
      ? <Skeleton className="h-3.5 w-5 shrink-0" />
      : <span className={cn('shrink-0 font-bold tabular-nums', part.value === 0 ? 'text-text-light' : COUNT_TONE[part.tone])}>{part.value}</span>}
    <span className="absolute inset-x-1.5 bottom-0 h-0.5 overflow-hidden rounded-full bg-text/8" aria-hidden="true">
      {!loading && share > 0 && <span className={cn('bar-grow absolute inset-y-0 left-0 rounded-full', bar)} style={{ width: `${share * 100}%` }} />}
    </span>
  </Link>
);

interface StatTileProps {
  schema: TileSchema;
  snapshot: OrgSnapshot;
  loading: boolean;
  index: number;
}

const StatTile = memo(({ schema, snapshot, loading, index }: StatTileProps) => {
  const total = schema.total(snapshot);
  const parts = schema.parts(snapshot);
  const Icon = schema.icon;
  const alert = !!schema.alertWhenAny && !loading && (total ?? 0) > 0;
  // An alert tile with nothing to flag goes quiet instead of shouting red at zero.
  const look = schema.alertWhenAny && !alert ? QUIET : schema;
  const most = Math.max(1, ...parts.map((part) => part.value ?? 0));
  return (
    <div
      style={{ '--stat-delay': `${index * 60}ms` } as CSSProperties}
      className={cn('stat-rise relative flex min-w-0 flex-col gap-2 rounded-2xl border p-3 transition-colors duration-150 ease-out active:scale-[0.985] sm:p-4 max-sm:rounded-xl max-sm:px-1 max-sm:py-2', look.surface)}
    >
      <Link
        to={schema.to}
        replace
        aria-label={`${schema.label}${total === null ? '' : `, ${total}`}`}
        className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50"
      />
      {/* Phones stack icon, number and a short label; from sm up the icon sits beside label and number. */}
      <span className="pointer-events-none flex min-w-0 items-center gap-3 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:text-center">
        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg text-white sm:size-11 sm:rounded-xl', look.tile)} aria-hidden="true">
          <Icon className="size-4 sm:size-5" />
        </span>
        <span className="flex min-w-0 max-w-full flex-col gap-0.5 max-sm:flex-col-reverse max-sm:items-center max-sm:gap-0">
          <span className="min-w-0 truncate t-meta font-display font-semibold text-text-secondary">
            {schema.short ? (
              <>
                <span className="sm:hidden">{schema.short}</span>
                <span className="max-sm:hidden">{schema.label}</span>
              </>
            ) : schema.label}
          </span>
          {loading ? (
            <Skeleton className="h-6 w-10" />
          ) : (
            <span className={cn('t-stat sm:t-figure', STAT_FIGURE, alert ? 'text-danger' : 'text-text')}>
              {total === null ? '-' : <CountUp value={total} fromZero />}
            </span>
          )}
        </span>
      </span>
      <span className="hidden min-w-0 flex-col gap-1 sm:flex">
        {parts.length === 0 && !loading
          ? <span className="t-meta text-text-muted">Nothing yet</span>
          : parts.map((part) => <PartRow key={part.key} part={part} share={(part.value ?? 0) / most} bar={look.tile} loading={loading} />)}
      </span>
    </div>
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
    <div
      aria-label="Overview"
      role="group"
      // Phones: five compact tiles in one row, like the Tickets and Delegation figures.
      className="grid w-full grid-cols-5 gap-1.5 sm:grid-cols-3 sm:gap-2 xl:grid-cols-5"
    >
      {TILE_ORDER.map((key, index) => (
        <StatTile key={key} schema={TILES[key]} snapshot={snapshot} loading={loading} index={index} />
      ))}
    </div>
  );
};
