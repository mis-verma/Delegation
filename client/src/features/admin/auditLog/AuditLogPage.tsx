import { useCallback, useMemo, useState } from 'react';
import { CalendarDays, ClipboardCheck, ClipboardList, History, Layers, ListTree, Settings2, TicketCheck, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageNav, EmptyState, IconChip, InlineError, PageHeader, Skeleton, SlidingTabs, ViewToggle, type SlidingTabOption, type ViewTab } from '../../../components';
import { useAuditLogsQuery } from './hook';
import { useUsersQuery } from '../hook';
import { AuditLogFilters } from './AuditLogFilters';
import { AuditLogCard } from './AuditLogCard';
import { AuditLogListRow } from './AuditLogListRow';
import { useAuditIdResolvers } from './useAuditIdResolvers';
import { dayKey, dayHeading, countActiveFilters } from './auditLogDisplay';
import type { AuditGroup, AuditLog, AuditLogFilter } from '../../../api/auditLogs';

const ALL = 'all';

type GroupTab = AuditGroup | typeof ALL;

const TABS: SlidingTabOption<GroupTab>[] = [
  { value: ALL, label: 'Everything', shortLabel: 'All', icon: Layers },
  { value: 'checklists', label: 'Checklists', shortLabel: 'Lists', icon: ClipboardCheck },
  { value: 'tickets', label: 'Tickets', icon: TicketCheck },
  { value: 'tasks', label: 'Delegations', shortLabel: 'Tasks', icon: ClipboardList },
  { value: 'people', label: 'People', icon: Users },
  { value: 'settings', label: 'Settings', shortLabel: 'Setup', icon: Settings2 },
];


type AuditView = 'cards' | 'list';

const VIEW_TABS: ViewTab<AuditView>[] = [
  { key: 'list', label: 'List' },
  { key: 'cards', label: 'Cards' },
];

const LIST_FRAME = 'flex flex-col divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/60 bg-surface';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

type DayGroup = { key: string; heading: string; logs: AuditLog[] };

const groupByDay = (logs: AuditLog[]): DayGroup[] => {
  const groups: DayGroup[] = [];
  for (const log of logs) {
    const key = dayKey(log.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.logs.push(log);
    else groups.push({ key, heading: dayHeading(log.createdAt), logs: [log] });
  }
  return groups;
};

const ListSkeleton = () => (
  <div className={LIST_FRAME}>
    {Array.from({ length: 8 }).map((_, i) => (
      <div key={i} className="flex items-start gap-3 px-3 py-2 sm:px-4">
        <Skeleton className="size-7 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-3/4 max-w-md" />
          <Skeleton className="h-3 w-40" />
        </div>
        <Skeleton className="hidden h-4 w-24 shrink-0 sm:block" />
      </div>
    ))}
  </div>
);

const CARD_GRID = 'grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3';

const CardSkeleton = () => (
  <div className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-surface">
    <div className="flex items-center gap-2 border-b border-border/50 px-3 py-2 sm:px-4">
      <Skeleton className="size-7 rounded-full" />
      <Skeleton className="h-4 w-24" />
      <Skeleton className="ml-auto h-4 w-16" />
    </div>
    <div className="flex flex-col gap-2 p-3 sm:p-4">
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-8 w-48 rounded-lg" />
    </div>
  </div>
);

const DayHeading = ({ heading, count }: { heading: string; count: number }) => (
  <h2 className="flex items-center gap-3">
    <span className="flex items-center gap-1.5 t-card font-display font-bold text-text">
      <CalendarDays size={16} strokeWidth={2.25} aria-hidden className="text-primary-600 dark:text-primary-300" />
      {heading}
    </span>
    <span className="rounded-full bg-primary-500/10 px-2 py-0.5 t-meta font-display font-semibold tabular-nums text-primary-700 dark:bg-primary-500/15 dark:text-primary-200">
      {plural(count, 'change', 'changes')}
    </span>
    <span aria-hidden className="h-px flex-1 bg-border/70" />
  </h2>
);

export const AuditLogPage = () => {
  const [filter, setFilter] = useState<AuditLogFilter>({ page: 1, limit: 30 });
  const [view, setView] = useState<AuditView>('list');
  const { data, isPending, isError, isFetching, refetch } = useAuditLogsQuery(filter, { keepPrevious: true });
  const { data: users } = useUsersQuery();
  const resolvers = useAuditIdResolvers(true);

  const patchFilter = useCallback((patch: Partial<AuditLogFilter>) =>
    setFilter((prev) => ({ ...prev, ...patch, page: 1 })), []);

  const clearPanelFilters = useCallback(() =>
    setFilter((prev) => ({ page: 1, limit: prev.limit, group: prev.group })), []);

  const groups = useMemo(() => groupByDay(data?.data ?? []), [data?.data]);
  const hasFilters = countActiveFilters(filter) > 0 || !!filter.group;
  const shown = data?.data.length ?? 0;

  return (
    <div className="flex w-full flex-col gap-6 pt-2.5">
      <PageHeader
        icon={History}
        title="Audit Log"
        subtitle="Every change recorded across the app: who did what, and when."
      />

      <div className="flex flex-col gap-3">
        <SlidingTabs
          label="Section"
          value={filter.group || ALL}
          options={TABS}
          onChange={(value) => patchFilter({ group: value === ALL ? undefined : value, entityType: undefined })}
          fill="stack"
        />

        <AuditLogFilters
          filter={filter}
          onChange={patchFilter}
          onClearAll={clearPanelFilters}
          users={users}
          trailing={(
            <>
              {data && (
                <span aria-live="polite" className="max-[379px]:hidden">
                  <IconChip icon={ListTree} tone="bg-primary-600" label={`${shown} of ${plural(data.meta.total, 'change', 'changes')}`} labelClassName="tabular-nums" />
                </span>
              )}
              <ViewToggle tabs={VIEW_TABS} value={view} onChange={setView} storageKey="view:audit-log" shortcuts={false} />
            </>
          )}
        />
      </div>

      {isError && <InlineError message="We couldn't load the audit log. Check your connection and try again." onRetry={() => refetch()} />}

      {isPending && view === 'list' && <ListSkeleton />}
      {isPending && view === 'cards' && (
        <div className={CARD_GRID}>
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      )}

      {!isPending && !isError && shown === 0 && (
        <EmptyState
          icon={History}
          title="Nothing recorded here yet"
          description="No changes match what you picked. Try another section, person or date range."
          action={hasFilters
            ? { label: 'Clear filters', onClick: () => setFilter({ page: 1, limit: filter.limit }) }
            : undefined}
        />
      )}

      {!isPending && !isError && shown > 0 && data && (
        <>
          <div className={cn('flex flex-col gap-6 transition-opacity duration-200', isFetching && 'opacity-60')} aria-busy={isFetching}>
            {groups.map((group) => (
              <section key={group.key} aria-label={group.heading} className="flex flex-col gap-3">
                <DayHeading heading={group.heading} count={group.logs.length} />
                {view === 'list' ? (
                  <ul className={LIST_FRAME}>
                    {group.logs.map((log) => <AuditLogListRow key={log.id} log={log} resolvers={resolvers} />)}
                  </ul>
                ) : (
                  <ul className={CARD_GRID}>
                    {group.logs.map((log) => <AuditLogCard key={log.id} log={log} resolvers={resolvers} />)}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <PageNav
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            onPageChange={(page) => setFilter((prev) => ({ ...prev, page }))}
          />
        </>
      )}
    </div>
  );
};
