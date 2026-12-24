import { useCallback, useMemo, useState } from 'react';
import { Building2, RotateCcw, Store, Trash2, Users } from 'lucide-react';
import {
  AppliedFilters, CardMenu, Combobox, COMPACT_CARD_ACTION, COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, LoadIn, PageHeader, PageNav, useConfirm,
  type AppliedFilter,
} from '../../../components';
import { OptionSection } from '../../../components/optionsSheet';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';
import type { RecycledRun } from '../../../api/checklistInstances';
import { OrgToolbar } from '../../admin/directory/OrgToolbar';
import { useAssignableUsersQuery, useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { formatDateTime, plural } from '../checklistDisplay';
import { usePurgeChecklistRunMutation, useRecycledChecklistRunsQuery, useRestoreChecklistRunMutation } from '../hook';
import { DeleteReasonDialog } from './DeleteReasonDialog';
import { RunSummaryCard } from './RunSummaryCard';

const PAGE_SIZE = 24;
const NO_FILTERS = { storeId: '', departmentId: '', assigneeId: '' };
type RecycleFilters = typeof NO_FILTERS;

interface RecycledRunCardProps {
  run: RecycledRun;
  busy: boolean;
  onRestore: (run: RecycledRun) => void;
  onPurge: (run: RecycledRun) => void;
}

const RecycledRunCard = ({ run, busy, onRestore, onPurge }: RecycledRunCardProps) => {
  const deleted = `Deleted ${formatDateTime(run.deletedAt)}`;
  return (
    <RunSummaryCard
      run={run}
      busy={busy}
      phoneNote={deleted}
      menu={
        <span className="sm:hidden">
          <CardMenu
            name={run.title}
            busy={busy}
            items={[
              { label: 'Restore', hint: 'Back to its normal lists', icon: RotateCcw, onClick: () => onRestore(run) },
              { label: 'Delete for good', hint: 'Cannot be undone', icon: Trash2, variant: 'destructive', separatorBefore: true, onClick: () => onPurge(run) },
            ]}
          />
        </span>
      }
      footer={
        <div className="grid grid-cols-2 divide-x divide-border">
          <button type="button" onClick={() => onRestore(run)} className={COMPACT_CARD_ACTION}>
            <RotateCcw aria-hidden />
            Restore
          </button>
          <button type="button" onClick={() => onPurge(run)} className={cn(COMPACT_CARD_ACTION, 'hover:bg-danger/10 hover:text-danger')}>
            <Trash2 aria-hidden />
            Delete for good
          </button>
        </div>
      }
    >
      <p className="mt-auto t-meta text-text-muted">{deleted}</p>
    </RunSummaryCard>
  );
};

export const AdminRecycleView = () => {
  const confirm = useConfirm();
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState<RecycleFilters>(NO_FILTERS);
  const [purging, setPurging] = useState<RecycledRun | null>(null);
  const q = useDebouncedValue(searchText.trim());

  const { data, isPending, isError, refetch } = useRecycledChecklistRunsQuery({
    page,
    limit: PAGE_SIZE,
    storeId: filters.storeId || undefined,
    departmentId: filters.departmentId || undefined,
    assigneeId: filters.assigneeId || undefined,
    q: q || undefined,
  });
  const { data: stores } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const { data: people } = useAssignableUsersQuery();
  const { mutate: restore, isPending: isRestoring, variables: restoreVars } = useRestoreChecklistRunMutation();
  const { mutate: purge, isPending: isPurging } = usePurgeChecklistRunMutation();

  const fields = useMemo(() => [
    { key: 'storeId' as const, label: 'Store', icon: Store, any: 'All stores', find: 'Find a store', options: (stores ?? []).filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.name })) },
    { key: 'departmentId' as const, label: 'Department', icon: Building2, any: 'All departments', find: 'Find a department', options: (departments ?? []).filter((d) => d.isActive).map((d) => ({ value: d.id, label: d.name })) },
    {
      key: 'assigneeId' as const, label: 'Person', icon: Users, any: 'Anyone', find: 'Find a person',
      options: (people ?? []).map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName ?? ''}`.trim() })).sort((a, b) => a.label.localeCompare(b.label)),
    },
  ], [stores, departments, people]);

  const patch = (next: Partial<RecycleFilters>) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, ...next }));
  };
  const applied: AppliedFilter[] = fields.filter((f) => filters[f.key]).map((f) => ({
    key: f.key,
    label: `${f.label}: ${f.options.find((o) => o.value === filters[f.key])?.label ?? 'Selected'}`,
    onRemove: () => patch({ [f.key]: '' }),
  }));
  const clearAll = () => {
    setSearchText('');
    patch(NO_FILTERS);
  };
  const total = data?.meta.total ?? 0;

  const askRestore = useCallback(async (run: RecycledRun) => {
    const ok = await confirm({
      title: 'Restore this run?',
      description: `"${run.title}" goes back to its normal lists and reports, exactly as it was when it was deleted.`,
      confirmLabel: 'Restore',
      cancelLabel: 'Keep it here',
    });
    if (ok) restore({ id: run.id });
  }, [confirm, restore]);

  const renderContent = () => {
    if (isPending) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: 6 }, (_, i) => <CompactCardSkeleton key={i} score={false} />)}
      </div>
    );
    if (isError) return <InlineError message="We couldn't load the recycle bin. Check your connection and try again." onRetry={() => refetch()} />;
    if (data.data.length === 0) return applied.length > 0 || q
      ? <EmptyState icon={Trash2} title="No runs match" description="Try another store, department, person or search." action={{ label: 'Clear filters', onClick: clearAll }} />
      : <EmptyState icon={Trash2} title="The bin is empty" description="Checklist runs an admin deletes wait here until you restore them or delete them for good." />;
    return (
      <LoadIn className={COMPACT_GRID}>
        {data.data.map((run) => (
          <RecycledRunCard key={run.id} run={run} busy={isRestoring && restoreVars?.id === run.id} onRestore={(r) => { void askRestore(r); }} onPurge={setPurging} />
        ))}
      </LoadIn>
    );
  };

  return (
    <div className="flex w-full flex-col gap-3 pt-2.5">
      <PageHeader icon={Trash2} title="Recycle bin" />

      <OrgToolbar
        searchLabel="Search deleted runs"
        searchPlaceholder="Search by title"
        searchText={searchText}
        onSearchText={(value) => { setSearchText(value); setPage(1); }}
        activeCount={applied.length}
        subtitle={plural(total, 'run')}
        showLabel={`Show ${plural(total, 'run')}`}
        canReset={applied.length > 0}
        onReset={() => patch(NO_FILTERS)}
        resultText={null}
        onClearFilters={clearAll}
      >
        {fields.map(({ key, label, icon, any, find, options }) => (
          <OptionSection key={key} icon={icon} label={label}>
            <Combobox label={label} value={filters[key]} onChange={(value) => patch({ [key]: value })} options={options} emptyOptionLabel={any} placeholder={any} searchPlaceholder={find} />
          </OptionSection>
        ))}
      </OrgToolbar>

      <AppliedFilters items={applied} onClearAll={() => patch(NO_FILTERS)} />

      {renderContent()}
      {data && data.meta.totalPages > 1 && <PageNav page={page} totalPages={data.meta.totalPages} onPageChange={setPage} className="pt-1" />}

      {purging && (
        <DeleteReasonDialog
          title="Delete for good?"
          description={`"${purging.title}" and its answers and photos are removed. This cannot be undone.`}
          confirmLabel="Delete for good"
          placeholder="For example: duplicate test run"
          isDeleting={isPurging}
          onDelete={(reason) => purge({ id: purging.id, reason }, { onSuccess: () => setPurging(null) })}
          onClose={() => setPurging(null)}
        />
      )}
    </div>
  );
};
