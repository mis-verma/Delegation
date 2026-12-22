import { useId, useMemo, useState } from 'react';
import { Building2, LayoutGrid, List, RotateCcw, Store, Trash2, Users } from 'lucide-react';
import {
  AppliedFilters, ApprovalStatusChip, Button, Combobox, EmptyState, ENTITY_CARD_CLASS, InlineError, Modal, PageHeader, PageNav, SearchField, Segmented, Skeleton, Textarea, type AppliedFilter,
} from '../../../components';
import { ChoiceChip, ChoiceClear, ChoiceWrap, OptionSection, OptionsSheet } from '../../../components/optionsSheet';
import { cn } from '@/lib/utils';
import { useConfirm } from '@/components/confirmDialog';
import { useAssignableUsersQuery, useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { usePurgeChecklistRunMutation, useRecycledChecklistRunsQuery, useRestoreChecklistRunMutation } from '../hook';
import { formatDateTime, formatDate, splitRunTitle } from '../checklistDisplay';
import type { RecycledRun } from '../../../api/checklistInstances';

type RecycleLayout = 'cards' | 'list';

const PAGE_SIZE = 18;
const PURGE_REASON_MIN = 3;
const NO_FILTERS = { storeId: '', departmentId: '', assigneeId: '', q: '' };
const LAYOUT_OPTIONS: { value: RecycleLayout; label: string; icon: typeof LayoutGrid }[] = [
  { value: 'cards', label: 'Cards', icon: LayoutGrid },
  { value: 'list', label: 'List', icon: List },
];
type RecycleFilters = typeof NO_FILTERS;

const PurgeRunDialog = ({ run, onClose }: { run: RecycledRun; onClose: () => void }) => {
  const reasonId = useId();
  const purge = usePurgeChecklistRunMutation();
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const ready = trimmed.length >= PURGE_REASON_MIN && !purge.isPending;
  const errorText = purge.error ? (purge.error instanceof Error ? purge.error.message : 'Something went wrong. Try again.') : null;

  const submit = () => {
    if (ready) purge.mutate({ id: run.id, reason: trimmed }, { onSuccess: onClose });
  };

  return (
    <Modal
      open
      onClose={() => { if (!purge.isPending) onClose(); }}
      title="Delete for good?"
      description={`"${run.title}" and its answers and photos are removed permanently. This cannot be undone.`}
      icon={<Trash2 size={18} aria-hidden="true" />}
      iconTone="danger"
      size="md"
      dirty={reason.length > 0}
      bodyClassName="flex flex-col gap-4"
      footer={(
        <div className="flex w-full justify-end gap-2">
          <Button type="button" variant="outline" disabled={purge.isPending} onClick={onClose}>Keep it</Button>
          <Button type="button" variant="danger" disabled={!ready} isLoading={purge.isPending} onClick={submit}>
            {!purge.isPending && <Trash2 size={14} aria-hidden="true" />}
            Delete for good
          </Button>
        </div>
      )}
    >
      <Textarea
        id={reasonId}
        label="Why is it being deleted?"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder="For example: duplicate test run"
        className="min-h-0 resize-none rounded-xl px-3 py-2.5"
      />
      {errorText && <p role="alert" className="t-meta font-display font-semibold text-danger">{errorText}</p>}
    </Modal>
  );
};

const RecycledRunActions = ({ run, onPurge }: { run: RecycledRun; onPurge: (run: RecycledRun) => void }) => {
  const confirm = useConfirm();
  const restore = useRestoreChecklistRunMutation();
  const restoring = restore.isPending && restore.variables?.id === run.id;

  const doRestore = async () => {
    const ok = await confirm({
      title: 'Restore this run?',
      description: `"${run.title}" goes back to its normal lists and reports, exactly as it was when it was deleted.`,
      confirmLabel: 'Restore',
      cancelLabel: 'Keep it recycled',
    });
    if (ok) restore.mutate({ id: run.id });
  };

  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="sm" onClick={() => onPurge(run)} className="text-danger hover:bg-danger/10">
        <Trash2 size={13} aria-hidden="true" />
        Delete for good
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={restore.isPending && !restoring}
        isLoading={restoring}
        onClick={() => void doRestore()}
      >
        {!restoring && <RotateCcw size={14} aria-hidden="true" />}
        Restore
      </Button>
    </div>
  );
};

/** "Checklist · Place": the place drops to its own quiet line so a long title is not one block of text. */
const RunTitle = ({ title, className }: { title: string; className?: string }) => {
  const { name, place } = splitRunTitle(title);
  return (
    <span className={cn('flex flex-col gap-0.5', className)}>
      <span className="t-card font-display font-semibold text-text leading-snug line-clamp-2 break-words">{name}</span>
      {place && <span className="t-meta text-text-muted line-clamp-1">{place}</span>}
    </span>
  );
};

const RecycledRunCard = ({ run, onPurge }: { run: RecycledRun; onPurge: (run: RecycledRun) => void }) => (
  <li className={cn(ENTITY_CARD_CLASS, 'flex h-full flex-col gap-3 p-3.5')}>
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <RunTitle title={run.title} />
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 t-meta text-text-muted">
          {run.storeName && <span className="inline-flex items-center gap-1.5"><Store size={12} aria-hidden="true" />{run.storeName}</span>}
          <span>{formatDate(run.periodStart)}</span>
        </p>
      </div>
      <ApprovalStatusChip status={run.verificationStatus} className="shrink-0" />
    </div>

    <div className="flex flex-1 flex-col gap-1.5">
      {run.departmentNames.length > 0 && (
        <p className="flex items-start gap-1.5 t-meta text-text-secondary">
          <Building2 size={12} className="shrink-0" aria-hidden="true" />
          <span className="line-clamp-2 break-words">{run.departmentNames.join(', ')}</span>
        </p>
      )}
      {run.assigneeNames.length > 0 && (
        <p className="flex items-start gap-1.5 t-meta text-text-secondary">
          <Users size={12} className="shrink-0" aria-hidden="true" />
          <span className="line-clamp-2 break-words">{run.assigneeNames.join(', ')}</span>
        </p>
      )}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
      <span className="t-meta text-text-muted">Deleted {formatDateTime(run.deletedAt)}</span>
      <RecycledRunActions run={run} onPurge={onPurge} />
    </div>
  </li>
);

const RecycledRunRow = ({ run, onPurge }: { run: RecycledRun; onPurge: (run: RecycledRun) => void }) => (
  <li className={cn(ENTITY_CARD_CLASS, 'flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4')}>
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex min-w-0 items-center gap-2">
        <RunTitle title={run.title} className="min-w-0" />
        <ApprovalStatusChip status={run.verificationStatus} className="shrink-0" />
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta text-text-muted">
        {run.storeName && <span className="inline-flex items-center gap-1"><Store size={12} aria-hidden="true" />{run.storeName}</span>}
        <span>{formatDate(run.periodStart)}</span>
        {run.departmentNames.length > 0 && (
          <span className="inline-flex min-w-0 items-center gap-1 break-words"><Building2 size={12} className="shrink-0" aria-hidden="true" />{run.departmentNames.join(', ')}</span>
        )}
        {run.assigneeNames.length > 0 && (
          <span className="inline-flex min-w-0 items-center gap-1 break-words"><Users size={12} className="shrink-0" aria-hidden="true" />{run.assigneeNames.join(', ')}</span>
        )}
      </p>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 sm:shrink-0 sm:justify-end">
      <span className="t-meta text-text-muted">Deleted {formatDateTime(run.deletedAt)}</span>
      <RecycledRunActions run={run} onPurge={onPurge} />
    </div>
  </li>
);

export const AdminRecycleView = () => {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<RecycleFilters>(NO_FILTERS);
  const [layout, setLayout] = useState<RecycleLayout>('cards');
  const [showFilters, setShowFilters] = useState(false);
  const [purging, setPurging] = useState<RecycledRun | null>(null);
  const { data, isPending, isError, isFetching, refetch } = useRecycledChecklistRunsQuery({
    page,
    limit: PAGE_SIZE,
    storeId: filters.storeId || undefined,
    departmentId: filters.departmentId || undefined,
    assigneeId: filters.assigneeId || undefined,
    q: filters.q.trim() || undefined,
  });
  const { data: stores } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const { data: people } = useAssignableUsersQuery();

  const storeOptions = useMemo(() => (stores ?? []).filter((s) => s.isActive), [stores]);
  const departmentOptions = useMemo(() => (departments ?? []).filter((d) => d.isActive), [departments]);
  const personOptions = useMemo(
    () => (people ?? [])
      .map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName ?? ''}`.trim() }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [people],
  );

  const activeCount = (filters.storeId ? 1 : 0) + (filters.departmentId ? 1 : 0) + (filters.assigneeId ? 1 : 0);
  const filtered = activeCount > 0 || !!filters.q.trim();

  const patch = (next: Partial<RecycleFilters>) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, ...next }));
  };
  const clearChoices = () => patch({ storeId: '', departmentId: '', assigneeId: '' });

  const applied: AppliedFilter[] = [
    ...(filters.storeId ? [{
      key: 'store',
      label: `Store: ${stores?.find((s) => s.id === filters.storeId)?.name ?? 'Selected'}`,
      onRemove: () => patch({ storeId: '' }),
    }] : []),
    ...(filters.departmentId ? [{
      key: 'department',
      label: `Department: ${departments?.find((d) => d.id === filters.departmentId)?.name ?? 'Selected'}`,
      onRemove: () => patch({ departmentId: '' }),
    }] : []),
    ...(filters.assigneeId ? [{
      key: 'person',
      label: `Person: ${personOptions.find((p) => p.value === filters.assigneeId)?.label ?? 'Selected'}`,
      onRemove: () => patch({ assigneeId: '' }),
    }] : []),
  ];

  return (
    <div className="view-enter flex w-full flex-col gap-4 sm:gap-5 pt-2.5">
      <PageHeader
        icon={Trash2}
        title="Recycle bin"
        subtitle="Checklist runs an admin deleted. Restore one to put it back exactly as it was, or delete it for good."
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          value={filters.q}
          onChange={(q) => patch({ q })}
          label="Search recycled runs"
          placeholder="Search by title"
          className="w-full flex-none sm:w-auto sm:flex-1"
        />
        <div className="flex shrink-0 items-center gap-2">
          <OptionsSheet
            isOpen={showFilters}
            setIsOpen={setShowFilters}
            activeCount={activeCount}
            subtitle={`${data?.data.length ?? 0} on this page`}
            onReset={clearChoices}
            canReset={activeCount > 0}
            triggerLabel="Filters"
            showLabel="Show runs"
            iconOnly
          >
            {storeOptions.length > 0 && (
              <OptionSection
                icon={Store}
                label="Store"
                aside={!!filters.storeId && <ChoiceClear onClick={() => patch({ storeId: '' })} />}
              >
                <ChoiceWrap>
                  {storeOptions.map((s) => (
                    <ChoiceChip
                      key={s.id}
                      active={filters.storeId === s.id}
                      onClick={() => patch({ storeId: filters.storeId === s.id ? '' : s.id })}
                    >
                      {s.name}
                    </ChoiceChip>
                  ))}
                </ChoiceWrap>
              </OptionSection>
            )}
            {departmentOptions.length > 0 && (
              <OptionSection
                icon={Building2}
                label="Department"
                aside={!!filters.departmentId && <ChoiceClear onClick={() => patch({ departmentId: '' })} />}
              >
                <ChoiceWrap>
                  {departmentOptions.map((d) => (
                    <ChoiceChip
                      key={d.id}
                      active={filters.departmentId === d.id}
                      onClick={() => patch({ departmentId: filters.departmentId === d.id ? '' : d.id })}
                    >
                      {d.name}
                    </ChoiceChip>
                  ))}
                </ChoiceWrap>
              </OptionSection>
            )}
            <OptionSection
              icon={Users}
              label="Person"
              aside={!!filters.assigneeId && <ChoiceClear onClick={() => patch({ assigneeId: '' })} />}
            >
              <Combobox
                id="recycle-person"
                label="Person"
                value={filters.assigneeId}
                onChange={(assigneeId) => patch({ assigneeId })}
                options={personOptions}
                emptyOptionLabel="Anyone"
                placeholder="Anyone"
                searchPlaceholder="Find a person"
              />
            </OptionSection>
          </OptionsSheet>
          {/* One card per row on a phone either way, so the layout switch is for wider screens only. */}
          <div className="max-sm:hidden">
            <Segmented
              label="Recycle bin layout"
              options={LAYOUT_OPTIONS.map((o) => ({ value: o.value, label: o.label, icon: <o.icon size={14} aria-hidden="true" /> }))}
              value={layout}
              onChange={setLayout}
            />
          </div>
        </div>
      </div>

      <AppliedFilters items={applied} onClearAll={clearChoices} />

      {isPending ? (
        layout === 'cards' ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 w-full rounded-2xl" />)}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
          </div>
        )
      ) : isError ? (
        <InlineError message="We couldn't load the recycle bin. Check your connection and try again." onRetry={() => refetch()} />
      ) : data.data.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title={filtered ? 'No runs match' : 'Nothing recycled'}
          description={filtered ? 'Try another store, department, person or search.' : 'Deleted checklist runs show up here until you delete them for good.'}
        />
      ) : (
        <>
          {layout === 'cards' ? (
            <ul className={cn('grid gap-3 sm:grid-cols-2 xl:grid-cols-3', isFetching && 'opacity-60')}>
              {data.data.map((run) => <RecycledRunCard key={run.id} run={run} onPurge={setPurging} />)}
            </ul>
          ) : (
            <ul className={cn('flex flex-col gap-2', isFetching && 'opacity-60')}>
              {data.data.map((run) => <RecycledRunRow key={run.id} run={run} onPurge={setPurging} />)}
            </ul>
          )}
          {data.meta.totalPages > 1 && <PageNav page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />}
        </>
      )}

      {purging && <PurgeRunDialog run={purging} onClose={() => setPurging(null)} />}
    </div>
  );
};
