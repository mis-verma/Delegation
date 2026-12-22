import { memo, useMemo, useState } from 'react';
import { ArrowLeft, CalendarPlus, ListTodo, ClipboardX } from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router';
import { Skeleton, Breadcrumbs, Button, EmptyState, InlineError, Loader, Switch, PANEL_CLASS, formatWeekdays } from '../../../components';
import { definitionState, STATE_LABEL, addPeoplePath } from './definitionState';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuth } from '../../../context/AuthContext';
import { useChecklistDefinitionQuery, useInstancesForDefinitionQuery, useStoresQuery, useSetChecklistDefinitionActiveMutation } from '../hook';
import { ApiError } from '../../../api/http';
import { DefinitionRunRow } from './DefinitionRunRow';
import {
  formatDate,
  instanceProgressStatus,
  INSTANCE_STATUS_LABEL,
  rateToneClass,
  rateBarClass,
  inverseRateToneClass,
  inverseRateBarClass,
  orgDayKey,
  orgWeekday,
  RECURRENCE_LABEL,
  isInstanceOverdue,
  plural,
  type InstanceProgressStatus,
} from '../checklistDisplay';
import { isDatedRecurrence, runEarlyDays } from '../recurrenceRegistry';
import { monthlyDueLabel } from './builder/dueWindow';
import { StoreCompletionList } from './StoreCompletionList';
import { NextExhibitionDialog } from './NextExhibitionDialog';
import { EXHIBITION_RESET_COPY } from './builder/exhibitionReset';
import type { ChecklistInstance } from '../../../api/checklistInstances';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';

const STATUS_ORDER: InstanceProgressStatus[] = ['TODO', 'IN_PROGRESS', 'COMPLETED'];

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const LIST_PATH = '/admin/scheduled-checklists';
const INSTANCE_LIMIT = 100;

const noRunReason = (definition: ChecklistDefinition): string => {
  const todayKey = orgDayKey(Date.now());
  const startKey = orgDayKey(new Date(definition.startDate).getTime());
  const weekday = orgWeekday();
  if (!definition.isActive && !definition.assigneeIds.length) return 'This checklist is a draft. Nobody is assigned yet. Add people and it goes live.';
  if (!definition.isActive) return 'This checklist is paused. Resume it with the status button at the top of this page to start creating runs.';
  if (startKey > todayKey) {
    return definition.recurrence === 'DAILY' || definition.recurrence === 'ONE_TIME'
      ? `It starts on ${formatDate(definition.startDate)}, and the first run is created that day.`
      : `It starts on ${formatDate(definition.startDate)}. The first run shows to staff 3 days before that.`;
  }
  if (!definition.assigneeIds.length) return 'Nobody is assigned yet. Edit it and pick who fills it in.';
  if (definition.recurrence === 'DAILY' && definition.activeWeekdays && !definition.activeWeekdays.includes(weekday)) {
    return `${DAY_NAMES[weekday]} isn't one of its working days (${formatWeekdays(definition.activeWeekdays)}). The next run is created on the next working day.`;
  }
  return `Today's run is created within the hour. If everyone assigned is on their week off today, there's no run today.`;
};

// Short enough to sit beside its label on a 320px phone.
const COPIES_LABEL = { SHARED: 'One shared', PER_DEPARTMENT: 'Per department', PER_USER: 'Per person' } as const;

interface RateTileProps {
  label: string;
  rate: number | null;
  emptyLabel: string;
  invert?: boolean;
  live?: boolean;
  caption?: string;
}

// Label, figure, bar. With no data the tile says so in words instead of a dash over an empty bar.
const RateTile = memo(function RateTile({ label, rate: rawRate, emptyLabel, invert = false, live = false, caption }: RateTileProps) {
  // Older payloads can omit a rate; treat that like no data.
  const rate = rawRate ?? null;
  const toneClass = live ? (r: number) => (r === 100 ? 'text-success' : 'text-text') : invert ? inverseRateToneClass : rateToneClass;
  const barClass = live ? (r: number) => (r === 100 ? 'bg-success' : 'bg-primary-500') : invert ? inverseRateBarClass : rateBarClass;
  return (
    <div className={cn(PANEL_CLASS, 'flex min-w-0 flex-col gap-1.5 p-3 sm:gap-2 sm:p-4')} title={rate === null ? emptyLabel : caption}>
      <span className="truncate t-meta font-display font-semibold text-text-muted">{label}</span>
      {rate === null ? (
        <p className="t-card font-display font-semibold leading-snug text-text-secondary">{emptyLabel}</p>
      ) : (
        <>
          <p className={cn('t-stat font-display tabular-nums leading-none', toneClass(rate))}>{rate}%</p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
            <div
              className={cn('h-full w-full origin-left rounded-full transition-transform duration-500 ease-out', barClass(rate))}
              style={{ transform: `scaleX(${rate / 100})` }}
            />
          </div>
          {caption && <span className="hidden t-meta font-display leading-snug text-text-muted sm:block">{caption}</span>}
        </>
      )}
    </div>
  );
});

const RATE_GRID: Record<number, string> = {
  1: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  2: 'grid-cols-2 lg:grid-cols-4',
  3: 'grid-cols-2 sm:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1',
  4: 'grid-cols-2 lg:grid-cols-4',
};

const groupByStatus = (instances: ChecklistInstance[]) =>
  STATUS_ORDER.map((status) => {
    const inGroup = instances.filter((i) => {
      const done = i.items.filter((x) => x.isDone).length;
      return instanceProgressStatus(done, i.items.length) === status;
    });
    const overdueCount = status === 'COMPLETED' ? 0 : inGroup.filter((i) => isInstanceOverdue(i, false)).length;
    return { status, instances: inGroup, overdueCount };
  }).filter((group) => group.instances.length > 0);

const PageSkeleton = () => (
  <div className="flex flex-col gap-6 w-full py-2 sm:py-4" aria-busy="true">
    <Skeleton className="h-5 w-64" />
    <div className="flex items-center justify-between gap-3">
      <Skeleton className="h-8 w-44 rounded-md" />
      <Skeleton className="h-8 w-40 rounded-md" />
    </div>
    <Skeleton className="min-h-40 w-full rounded-2xl" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <Skeleton className="min-h-28 w-full rounded-2xl" />
      <Skeleton className="min-h-28 w-full rounded-2xl" />
      <Skeleton className="min-h-28 w-full rounded-2xl" />
    </div>
  </div>
);

export const ChecklistDefinitionDetail = () => {
  const { definitionId = '' } = useParams();
  const navigate = useNavigate();
  const { data: definition, isPending, isError, error, refetch } = useChecklistDefinitionQuery(definitionId);
  const isDeleted = error instanceof ApiError && error.status === 404;
  const {
    data: instances,
    isPending: instancesPending,
    isError: instancesError,
    refetch: refetchInstances,
  } = useInstancesForDefinitionQuery(definitionId, { limit: INSTANCE_LIMIT });
  const { data: stores } = useStoresQuery();
  
  const { user } = useAuth();
  const setActiveMutation = useSetChecklistDefinitionActiveMutation();
  const canManage = user?.role === 'ADMIN' || user?.role === 'PC';
  const [nextExhibitionOpen, setNextExhibitionOpen] = useState(false);

  const storeNameById = useMemo(() => (stores ? new Map(stores.map((s) => [s.id, s.name])) : null), [stores]);
  const storeNames = useMemo(() => {
    if (!definition || !storeNameById) return null;
    return definition.storeIds.map((id) => storeNameById.get(id) ?? 'Unknown store').join(', ');
  }, [definition, storeNameById]);

  const groups = useMemo(() => groupByStatus(instances ?? []), [instances]);

  if (isPending) return <PageSkeleton />;

  if (isDeleted) {
    return (
      <div className="w-full py-8">
        <EmptyState
          icon={ClipboardX}
          title="This checklist was deleted"
          description={'Its history is still on the Compliance Board. Turn on "Show deleted checklists" there to see it.'}
          action={{ label: 'Back to Recurring Checklists', icon: ArrowLeft, onClick: () => navigate(LIST_PATH) }}
        />
      </div>
    );
  }

  if (isError || !definition) {
    return (
      <div className="w-full py-6">
        <InlineError message="We couldn't load this checklist. Check your connection and try again." onRetry={() => refetch()} />
      </div>
    );
  }

  const multiStore = definition.storeIds.length > 1;
  const currentRate = definition.currentRate ?? null;
  const completionRate = definition.completionRate ?? null;
  const qualityRate = definition.qualityRate ?? null;
  const issueRate = definition.issueRate ?? null;
  // Only tiles with something to say. Photo proof and Flagged only apply to checklists that have those questions.
  const rateTiles: RateTileProps[] =
    currentRate === null && completionRate === null && qualityRate === null && issueRate === null
      ? []
      : [
          ...(currentRate !== null
            ? [{ label: definition.recurrence === 'DAILY' ? 'Today' : 'This run', caption: multiStore ? 'All stores together. See each store below' : undefined, rate: currentRate, emptyLabel: '', live: true }]
            : []),
          {
            label: 'All time',
            caption: multiStore ? 'Every run since it started, all stores together' : 'Every run since it started',
            rate: completionRate,
            emptyLabel: 'No runs done yet',
          },
          ...(qualityRate !== null ? [{ label: 'Photo proof', rate: qualityRate, emptyLabel: '', caption: 'Photo checks that passed' }] : []),
          ...(issueRate !== null ? [{ label: 'Flagged', rate: issueRate, emptyLabel: '', invert: true, caption: 'Yes/No answers that raised an issue' }] : []),
        ];

  return (
    <div className="flex flex-col gap-4 w-full py-2 sm:gap-6 sm:py-4">
      <Breadcrumbs
        items={[
          { label: 'Dashboard', to: '/' },
          { label: 'Admin', to: '/admin' },
          { label: 'Recurring Checklists', to: LIST_PATH },
          { label: definition.name },
        ]}
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        {canManage && !!definition.exhibitionRanges?.length && (
          <Button
            variant="outline"
            size="sm"
            className="pointer-coarse:h-11"
            title="End the running exhibition yesterday and start a new one today"
            onClick={() => setNextExhibitionOpen(true)}
          >
            <CalendarPlus size={16} aria-hidden="true" />
            Next exhibition
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="pointer-coarse:h-11"
          title="Make a new checklist with the same stores, people, schedule and questions"
          onClick={() => navigate(`${LIST_PATH}/builder?copyFrom=${definition.id}`)}
        >
          Duplicate
        </Button>
        <Button variant="primary" size="sm" className="pointer-coarse:h-11" onClick={() => navigate(`${LIST_PATH}/builder/${definition.id}`)}>
          <span className="sm:hidden">Edit</span>
          <span className="hidden sm:inline">Edit in builder</span>
        </Button>
      </div>

      <div className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-4 sm:gap-4 sm:p-6')}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
              <h1 className="text-lg sm:text-xl font-display font-bold text-text tracking-tight leading-snug line-clamp-2 break-words">
                {definition.name}
              </h1>
              {definition.description ? (
                <p className="t-meta sm:text-sm font-display text-text-muted leading-relaxed">
                  {definition.description}
                </p>
              ) : (
                <p className="hidden t-meta font-display italic text-text-muted sm:block">
                  No description yet.
                </p>
              )}
          </div>

          {canManage && definitionState(definition) === 'draft' ? (
            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-full border border-warning/40 px-2.5 py-1 t-meta font-display font-semibold text-warning">Draft</span>
              <Button variant="primary" size="sm" className="pointer-coarse:h-11" onClick={() => navigate(addPeoplePath(definition.id))}>
                Add people
              </Button>
            </div>
          ) : canManage ? (
            <label className="flex items-center gap-2 min-h-11 sm:min-h-9 shrink-0 cursor-pointer">
              <span className={cn('t-meta font-display font-semibold', definition.isActive ? 'text-text-secondary' : 'text-text-muted')}>
                {STATE_LABEL[definitionState(definition)]}
              </span>
              {setActiveMutation.isPending ? (
                <span className="flex h-6 w-11 items-center justify-center"><Loader size="sm" variant="slate" className="size-4" /></span>
              ) : (
                <Switch checked={definition.isActive} onChange={(next) => setActiveMutation.mutate({ id: definition.id, isActive: next })} />
              )}
              <span className="sr-only">{definition.isActive ? 'Pause' : 'Resume'} {definition.name}</span>
            </label>
          ) : (
            <Badge variant={definition.isActive ? 'success' : 'neutral'} className="shrink-0">
              {STATE_LABEL[definitionState(definition)]}
            </Badge>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border/60 pt-3 t-meta font-display sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-6 sm:pt-4">
          {[
            { label: 'Stores', value: definition.storeIds.length === 0 ? 'None' : String(definition.storeIds.length), title: storeNames ?? undefined },
            { label: 'Repeats', value: definition.exhibitionRanges?.length ? EXHIBITION_RESET_COPY[definition.exhibitionReset ?? 'EXHIBITION'].repeats : RECURRENCE_LABEL[definition.recurrence] ?? definition.recurrence },
            { label: 'Assigned', value: String(definition.assigneeIds.length) },
            { label: 'Starts', value: formatDate(definition.startDate) },
            { label: 'Due', value: definition.recurrence === 'MONTHLY' ? `${monthlyDueLabel(definition.occurrenceDays ?? [])} of the month` : '' },
            { label: 'Shows early', value: isDatedRecurrence(definition.recurrence) ? plural(runEarlyDays(definition), 'day') : '' },
            { label: 'Can finish late', value: isDatedRecurrence(definition.recurrence) ? plural(definition.lateDays ?? 0, 'day') : '' },
            { label: 'Copies', value: COPIES_LABEL[definition.responseMode] },
            { label: 'Version', value: `v${definition.version}` },
          ].filter((m) => m.value).map((m) => (
            <div key={m.label} className="flex min-w-0 items-baseline gap-1.5" title={m.title}>
              <dt className="shrink-0 text-text-muted">{m.label}</dt>
              <dd className="min-w-0 break-words font-semibold tabular-nums text-text">{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {rateTiles.length === 0 ? (
        <p className={cn(PANEL_CLASS, 't-meta font-display text-text-muted px-4 py-3')}>
          Scores show here after the first run is filled in.
        </p>
      ) : (
        <div className={cn('grid gap-3 sm:gap-4', RATE_GRID[rateTiles.length])}>
          {rateTiles.map((tile) => <RateTile key={tile.label} {...tile} />)}
        </div>
      )}

      {multiStore && instances && (
        <StoreCompletionList storeIds={definition.storeIds} storeNameById={storeNameById} instances={instances} />
      )}

      <section className="flex flex-col gap-4" aria-labelledby="runs-heading">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id="runs-heading" className="t-card font-display font-bold text-text">
            Runs{instances ? ` (${instances.length}${instances.length === INSTANCE_LIMIT ? '+' : ''})` : ''}
          </h2>
          {instances && instances.length >= INSTANCE_LIMIT && (
            <Link
              to="/team/fill/compliance"
              className="inline-flex items-center min-h-11 sm:min-h-0 t-meta font-display font-medium text-primary-600 dark:text-primary-400 hover:underline underline-offset-2"
            >
              Showing the latest {INSTANCE_LIMIT}. See every run on the Compliance board
            </Link>
          )}
        </div>

        {instancesPending ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="min-h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : instancesError ? (
          <InlineError message="We couldn't load the runs. Check your connection and try again." onRetry={() => refetchInstances()} />
        ) : groups.length === 0 ? (
          <EmptyState icon={ListTodo} title="No runs yet" description={noRunReason(definition)} />
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.status} className="flex flex-col gap-2">
                <h3 className="t-meta font-display font-semibold text-text-secondary">
                  {INSTANCE_STATUS_LABEL[group.status]} · <span className="tabular-nums">{group.instances.length}</span>
                  {group.overdueCount > 0 && <span className="text-danger"> · {group.overdueCount} overdue</span>}
                </h3>
                <div className="grid gap-2 lg:grid-cols-2">
                  {group.instances.map((instance) => (
                    <DefinitionRunRow
                      key={instance.id}
                      instance={instance}
                      storeName={multiStore ? (instance.storeId ? storeNameById?.get(instance.storeId) ?? 'Unknown store' : 'Unknown store') : undefined}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {nextExhibitionOpen && definition.exhibitionRanges && (
        <NextExhibitionDialog
          open
          onClose={() => setNextExhibitionOpen(false)}
          definitionId={definition.id}
          ranges={definition.exhibitionRanges}
          reset={definition.exhibitionReset ?? 'EXHIBITION'}
          runs={instances ?? []}
          storeNameById={storeNameById}
        />
      )}
    </div>
  );
};
