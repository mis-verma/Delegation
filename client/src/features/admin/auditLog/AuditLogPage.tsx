import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ClipboardCheck, ClipboardList, History, Layers, Settings2, TicketCheck, Users } from 'lucide-react';
import { PageNav, EmptyState, InlineError, PageHeader, PageTabPanel, PageTabs, Skeleton, ViewToggle, type PageTab, type ViewTab } from '../../../components';
import { useAuditLogsQuery } from './hook';
import { useUsersQuery } from '../hook';
import { AuditLogFilters } from './AuditLogFilters';
import { AuditLogCard } from './AuditLogCard';
import { AuditLogListRow } from './AuditLogListRow';
import { useAuditIdResolvers } from './useAuditIdResolvers';
import { dayKey, dayHeading, countActiveFilters } from './auditLogDisplay';
import type { AuditGroup, AuditLog, AuditLogFilter } from '../../../api/auditLogs';
import { useViewSwap } from '@/lib/useViewSwap';
import { CARD_CLASS } from '@/components/card';
import { cn } from '@/lib/utils';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const ALL = 'all';

type GroupTab = AuditGroup | typeof ALL;

const TABS: readonly PageTab<GroupTab>[] = [
  { value: ALL, label: 'Everything', short: 'All', icon: Layers },
  { value: 'checklists', label: 'Checklists', short: 'Lists', icon: ClipboardCheck },
  { value: 'tickets', label: 'Tickets', icon: TicketCheck },
  { value: 'tasks', label: 'Delegations', short: 'Tasks', icon: ClipboardList },
  { value: 'people', label: 'People', icon: Users },
  { value: 'settings', label: 'Settings', short: 'Setup', icon: Settings2 },
];

type AuditView = 'cards' | 'list';

const VIEW_TABS: ViewTab<AuditView>[] = [
  { key: 'list', label: 'List' },
  { key: 'cards', label: 'Cards' },
];

const LIST_FRAME = `${CARD_CLASS} flex flex-col divide-y divide-border/50 overflow-hidden`;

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
  <div className={cn(CARD_CLASS, 'flex flex-col overflow-hidden')}>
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
  <h2 className="flex items-baseline gap-2 t-section font-display font-bold text-text">
    {heading}
    <span className="t-meta font-medium tabular-nums text-text-muted">{plural(count, 'change', 'changes')}</span>
  </h2>
);

export const AuditLogPage = () => {
  const [params, setParams] = useSearchParams();
  const sectionParam = params.get('section');
  const section: GroupTab = TABS.find((t) => t.value === sectionParam)?.value ?? ALL;
  const group = section === ALL ? undefined : section;
  const [saved, setFilter] = useKeptOnBack<AuditLogFilter>('filter', { page: 1, limit: 30 });
  // The section is in the address, so Back returns to the one before. A filter made in another section starts over.
  const filter = useMemo<AuditLogFilter>(() => (saved.group === group ? saved : { ...saved, group, entityType: undefined, page: 1 }), [saved, group]);
  const setSection = (next: GroupTab) => setParams(next === ALL ? {} : { section: next });
  const [view, setView] = useState<AuditView>('list');
  const { stageRef, swapView } = useViewSwap(view, setView);
  const { data, isPending, isError, isFetching, refetch } = useAuditLogsQuery(filter, { keepPrevious: true });
  const { data: users } = useUsersQuery();
  const resolvers = useAuditIdResolvers(true);

  const patchFilter = useCallback((patch: Partial<AuditLogFilter>) =>
    setFilter({ ...filter, ...patch, page: 1 }), [filter, setFilter]);

  const clearPanelFilters = useCallback(() =>
    setFilter({ page: 1, limit: filter.limit, group }), [filter.limit, group, setFilter]);

  const groups = useMemo(() => groupByDay(data?.data ?? []), [data?.data]);
  const hasFilters = countActiveFilters(filter) > 0 || !!filter.group;
  const shown = data?.data.length ?? 0;

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader icon={History} title="Audit log" />

      <PageTabs label="Section" tabs={TABS} value={section} onChange={setSection}>
        <PageTabPanel value={section} className="flex flex-col gap-4">
          <AuditLogFilters
            filter={filter}
            onChange={patchFilter}
            onClearAll={clearPanelFilters}
            users={users}
            summary={data ? `${shown} of ${plural(data.meta.total, 'change', 'changes')}` : ''}
            trailing={<ViewToggle tabs={VIEW_TABS} value={view} onChange={swapView} storageKey="view:audit-log" shortcuts={false} iconOnly />}
          />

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
                ? { label: 'Clear filters', onClick: () => { setFilter({ page: 1, limit: filter.limit }); if (group) setSection(ALL); } }
                : undefined}
            />
          )}

          {!isPending && !isError && shown > 0 && data && (
            <>
              <div ref={stageRef} className="relative flex flex-col gap-5" aria-busy={isFetching}>
                {groups.map((group) => (
                  <section key={group.key} aria-label={group.heading} className="flex flex-col gap-2">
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
                onPageChange={(page) => setFilter({ ...filter, page })}
              />
            </>
          )}
        </PageTabPanel>
      </PageTabs>
    </div>
  );
};
