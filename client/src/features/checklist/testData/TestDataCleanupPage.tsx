import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardX, Clock, FileClock, Trash2 } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Button, Combobox, COMPACT_GRID, CompactCardSkeleton, DateRangePicker, EmptyState, IconChip, InlineError, LoadIn, PageHeader, PANEL_CLASS, Skeleton, STICKY_BAR,
  type DateRangeValue,
} from '../../../components';
import { cn } from '@/lib/utils';
import { checklistInstanceApi, type TestRunFilter } from '../../../api/checklistInstances';
import { errorMessage } from '../../../lib/queryHelpers';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { plural } from '../checklistDisplay';
import { useDeleteTestRunsMutation } from '../hook';
import { DeleteReasonDialog } from '../instance/DeleteReasonDialog';
import { RunSummaryCard } from '../instance/RunSummaryCard';
import { ChecklistMultiPicker } from './ChecklistMultiPicker';
import { PeopleTicks } from './PeopleTicks';

const NOBODY: ReadonlySet<string> = new Set<string>();

const pad = (n: number) => String(n).padStart(2, '0');
const dayString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type Place = { id: string; name: string; isActive: boolean };
const placeOptions = (places: readonly Place[] | undefined) =>
  (places ?? []).filter((p) => p.isActive).map((p) => ({ value: p.id, label: p.name })).sort((a, b) => a.label.localeCompare(b.label));

export const TestDataCleanupPage = () => {
  const [definitionIds, setDefinitionIds] = useState<string[]>([]);
  const [storeId, setStoreId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [range, setRange] = useState<DateRangeValue>({ from: null, to: null });
  const [unticked, setUnticked] = useState<{ key: string; ids: ReadonlySet<string> }>({ key: '', ids: NOBODY });
  const [asking, setAsking] = useState(false);
  const { mutate: deleteRuns, isPending: isDeleting } = useDeleteTestRunsMutation();

  const { data: stores } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const storeOptions = useMemo(() => placeOptions(stores), [stores]);
  const departmentOptions = useMemo(() => placeOptions(departments), [departments]);

  const scope = {
    ...(definitionIds.length ? { definitionIds } : {}),
    ...(storeId ? { storeId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(range.from ? { fromDate: dayString(range.from) } : {}),
    ...(range.to ? { toDate: dayString(range.to) } : {}),
  };
  const scopeKey = JSON.stringify(scope);
  const hasScope = definitionIds.length > 0 || !!range.to;

  const { data: checklists, isLoading: loadingChecklists } = useQuery({
    queryKey: ['checklist-instances', 'cleanup-checklists'] as const,
    queryFn: () => checklistInstanceApi.cleanupChecklists(),
    staleTime: 60_000,
  });
  const people = useQuery({
    queryKey: ['checklist-instances', 'cleanup-people', scopeKey] as const,
    queryFn: () => checklistInstanceApi.cleanupPeople(scope),
    enabled: hasScope,
    staleTime: 30_000,
  });

  // Ticks belong to the choices they were made under, so new choices start with everyone ticked again.
  const excluded = unticked.key === scopeKey ? unticked.ids : NOBODY;
  const everyone = people.data ?? [];
  const filter: TestRunFilter = { ...scope, userIds: everyone.filter((p) => !excluded.has(p.id)).map((p) => p.id) };
  const ready = hasScope && !!filter.userIds?.length;

  const preview = useQuery({
    queryKey: ['checklist-instances', 'cleanup-preview', JSON.stringify(filter)] as const,
    queryFn: () => checklistInstanceApi.previewTestRuns(filter),
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const found = ready ? preview.data : undefined;
  // The last count stays on screen while a new one loads, but nothing can be deleted by it.
  const counting = preview.isFetching;

  const remove = (reason: string) => {
    if (!found || counting) return;
    deleteRuns({ ...filter, expectedCount: found.total, reason }, {
      onSuccess: () => { setAsking(false); void people.refetch(); },
      onError: () => { void preview.refetch(); },
    });
  };

  const renderFound = () => {
    if (preview.isError) return <InlineError message={errorMessage(preview.error, "We couldn't count the runs. Try again.")} onRetry={() => void preview.refetch()} />;
    if (!found) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: 3 }, (_, i) => <CompactCardSkeleton key={i} score={false} />)}
      </div>
    );
    if (found.total === 0) return <EmptyState icon={ClipboardX} title="Nothing to remove" description="No runs match these choices." />;
    return (
      <section className="flex flex-col gap-3" aria-label="What will be removed">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="t-section font-display font-bold text-text">
            What will be removed
            {found.total > found.sample.length && <span className="block t-meta font-medium text-text-muted">Latest {found.sample.length} of {found.total}</span>}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {found.approved > 0 && <IconChip disc icon={CheckCircle2} tone="bg-success-strong" label={`${found.approved} approved`} />}
            {found.pending > 0 && <IconChip disc icon={Clock} tone="bg-status-verify" label={`${found.pending} waiting`} />}
            {found.notSubmitted > 0 && <IconChip disc icon={FileClock} tone="bg-text-muted" label={`${found.notSubmitted} not submitted`} />}
          </div>
        </div>
        <LoadIn className={COMPACT_GRID}>
          {found.sample.map((run) => <RunSummaryCard key={run.id} run={run} phoneNote={run.assigneeNames.join(', ')} />)}
        </LoadIn>
      </section>
    );
  };

  const renderResult = () => {
    if (!hasScope) return <EmptyState icon={ClipboardX} title="Pick a checklist or some days" description="The runs that match show here first. Nothing is deleted until you say so." />;
    if (people.isPending) return (
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading people">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
      </div>
    );
    if (people.isError) return <InlineError message={errorMessage(people.error, "We couldn't load the people. Try again.")} onRetry={() => void people.refetch()} />;
    if (everyone.length === 0) return <EmptyState icon={ClipboardX} title="Nothing to remove" description="Nobody has a run for these choices." />;
    return (
      <>
        <PeopleTicks key={scopeKey} people={everyone} excluded={excluded} onChange={(ids) => setUnticked({ key: scopeKey, ids })} />
        {ready ? renderFound() : <EmptyState icon={ClipboardX} title="Everyone is unticked" description="Tick at least one person to see their runs." />}
      </>
    );
  };

  return (
    <div className="flex w-full flex-col gap-4 pt-2.5">
      <PageHeader icon={ClipboardX} title="Remove old runs" />

      <section className={cn(PANEL_CLASS, 'grid grid-cols-2 gap-3 p-3 sm:p-4 xl:grid-cols-4')} aria-label="Which runs">
        <div className="flex min-w-0 flex-col gap-1.5 max-sm:col-span-2">
          <span className="t-label">Checklist</span>
          <ChecklistMultiPicker checklists={checklists ?? []} selectedIds={definitionIds} onChange={setDefinitionIds} isLoading={loadingChecklists} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 max-sm:col-span-2">
          <span className="t-label">Days</span>
          <DateRangePicker value={range} onChange={setRange} placeholder="Every day" />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="t-label">Store</span>
          <Combobox label="Store" value={storeId} onChange={setStoreId} options={storeOptions} emptyOptionLabel="All" placeholder="All" searchPlaceholder="Find a store" />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="t-label">Department</span>
          <Combobox label="Department" value={departmentId} onChange={setDepartmentId} options={departmentOptions} emptyOptionLabel="All" placeholder="All" searchPlaceholder="Find a department" />
        </div>
      </section>

      {renderResult()}

      {found && found.total > 0 && !preview.isError && (
        <div role="region" aria-label="Delete these runs" className={STICKY_BAR}>
          <span className="flex min-w-0 flex-1 flex-col" aria-live="polite">
            <span className="t-card font-display font-bold tabular-nums text-text">{counting ? 'Counting…' : plural(found.total, 'run')}</span>
            <span className="t-meta text-text-muted max-sm:hidden">They stop counting in scores and reports.</span>
          </span>
          <Button type="button" variant="danger" size="sm" disabled={counting} onClick={() => setAsking(true)} className="pointer-coarse:h-11">
            <Trash2 aria-hidden />
            Delete for good
          </Button>
        </div>
      )}

      {asking && found && (
        <DeleteReasonDialog
          title={`Delete ${plural(found.total, 'run')} for good?`}
          description={`Their answers, photos and scores are removed.${excluded.size ? ' Runs shared with anyone you unticked stay.' : ''} This cannot be undone.`}
          confirmLabel={`Delete ${found.total}`}
          placeholder="For example: test runs from before we went live"
          isDeleting={isDeleting || counting}
          onDelete={remove}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
};
