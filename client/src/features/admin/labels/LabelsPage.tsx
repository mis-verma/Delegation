import { useCallback, useMemo, useState } from 'react';
import { CircleOff, Merge, Tags, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, EmptyState, InlineError, PageHeader, SearchField, Skeleton, ViewToggle, useConfirm, type ViewTab } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useBulkDeleteTagsMutation, useMergeTagsMutation, useTagCleanupQuery } from '../../tags/hook';
import type { TagDuplicateGroup, TagUsage } from '../../../api/tags';
import { StatusFigureStats, type StatusFigureItem } from '../../dashboard/StatusFigureStats';
import { StatusPhoneStrip } from '../../dashboard/StatusPhoneStrip';
import { alertTone, doneTone, plainTone, type StatusPhoneItem } from '../../dashboard/statusPhoneItems';
import { DuplicateGroups } from './DuplicateGroups';
import { LabelCard } from './LabelCard';
import { LabelRow } from './LabelRow';
import { SelectBox } from './labelParts';
import { LIST_COLS, isUnused, plural } from './labelUsage';

type LabelView = 'cards' | 'list';
type Show = 'all' | 'used' | 'unused' | 'dupes';

const VIEW_TABS: ViewTab<LabelView>[] = [
  { key: 'cards', label: 'Cards' },
  { key: 'list', label: 'List' },
];

const SHOW_ITEMS: readonly StatusFigureItem<Show>[] = [
  { key: 'all', kind: 'total', tone: { icon: Tags, tile: 'bg-primary-600', selected: 'border-primary-500/45 bg-primary-500/[0.06]' }, label: 'All labels', short: 'All', help: 'Every label. Tap to show them all.' },
  { key: 'used', kind: 'completed', label: 'In use', help: 'On at least one ticket or delegation.' },
  { key: 'unused', kind: 'total', tone: { icon: CircleOff, tile: 'bg-text-muted', selected: 'border-primary-500/45 bg-primary-500/[0.06]' }, label: 'Unused', help: 'Nothing uses these, so they are safe to delete.' },
  { key: 'dupes', kind: 'late', tone: { icon: Merge, tile: 'bg-danger', selected: 'border-danger/50 bg-danger/[0.06]' }, label: 'Spelled 2 ways', short: 'Doubles', help: 'The same label written more than one way. Merge them.' },
];

const PHONE_ITEMS: readonly StatusPhoneItem<Show>[] = [
  { key: 'all', label: 'All', tone: plainTone },
  { key: 'used', label: 'In use', tone: doneTone, labelTone: 'text-success' },
  { key: 'unused', label: 'Unused', tone: plainTone },
  { key: 'dupes', label: 'Doubles', tone: alertTone },
];

const showMatches = (tag: TagUsage, show: Show, dupeIds: ReadonlySet<string>) => {
  if (show === 'used') return !isUnused(tag);
  if (show === 'unused') return isUnused(tag);
  if (show === 'dupes') return dupeIds.has(tag.id);
  return true;
};

const LIST_FRAME = 'flex flex-col divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/60 bg-surface';

const CardSkeleton = () => (
  <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
    <div className="flex items-start gap-3">
      <Skeleton className="size-9 shrink-0 rounded-xl" />
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <Skeleton className="h-12 rounded-lg" />
      <Skeleton className="h-12 rounded-lg" />
    </div>
  </div>
);

const LoadingState = ({ view }: { view: LabelView }) => (
  <div aria-busy="true" className="flex flex-col gap-3">
    <Skeleton className="h-16 rounded-2xl" />
    {view === 'cards' ? (
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
    ) : (
      <div className={LIST_FRAME}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex min-h-14 items-center gap-3 px-3 sm:px-4">
            <Skeleton className="h-7 w-40 rounded-full" />
          </div>
        ))}
      </div>
    )}
  </div>
);

export const LabelsPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const confirm = useConfirm();
  const { data, isPending, isError, refetch } = useTagCleanupQuery();
  const bulkDelete = useBulkDeleteTagsMutation();
  const merge = useMergeTagsMutation();
  const [view, setView] = useState<LabelView>('cards');
  const [show, setShow] = useState<Show>('all');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [mergingKey, setMergingKey] = useState<string | null>(null);

  const tags = useMemo(() => data?.tags ?? [], [data]);
  const dupeIds = useMemo(
    () => new Set((data?.duplicates ?? []).flatMap((group) => [group.keep.id, ...group.merge.map((tag) => tag.id)])),
    [data],
  );
  const counts = useMemo<Record<Show, number>>(() => {
    const unused = tags.filter(isUnused).length;
    return { all: tags.length, used: tags.length - unused, unused, dupes: dupeIds.size };
  }, [tags, dupeIds]);
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return tags.filter((tag) => showMatches(tag, show, dupeIds) && (!needle || tag.name.toLowerCase().includes(needle)));
  }, [tags, show, dupeIds, search]);
  const selected = useMemo(() => shown.filter((tag) => picked.has(tag.id)), [shown, picked]);
  const removable = selected.filter(isUnused);
  const unusedShown = shown.filter(isUnused);
  const keptCount = selected.length - removable.length;
  const allPicked = shown.length > 0 && selected.length === shown.length;

  const toggle = useCallback((id: string) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }), []);
  const toggleShow = (key: Show) => setShow((prev) => (prev === key ? 'all' : key));
  const clearFilters = () => {
    setSearch('');
    setShow('all');
  };

  const removeSelected = async () => {
    if (!removable.length) return;
    const ok = await confirm({
      title: `Delete ${plural(removable.length, 'label', 'labels')}?`,
      description: `${removable.map((tag) => tag.name).join(', ')}. ${keptCount > 0 ? `${keptCount} more stay, because tickets or delegations still use them. ` : ''}This can't be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    bulkDelete.mutate(removable.map((tag) => tag.id), { onSuccess: () => setPicked(new Set()) });
  };

  const mergeGroup = async (group: TagDuplicateGroup) => {
    const ok = await confirm({
      title: `Merge into "${group.keep.name}"?`,
      description: `${group.merge.map((tag) => tag.name).join(', ')} will be replaced by "${group.keep.name}" everywhere they are used. Nothing loses its label. This can't be undone.`,
      confirmLabel: 'Merge',
      variant: 'danger',
    });
    if (!ok) return;
    setMergingKey(group.key);
    merge.mutate(
      { fromIds: group.merge.map((tag) => tag.id), intoId: group.keep.id },
      { onSettled: () => setMergingKey(null) },
    );
  };

  const failed = isError && !data;
  const loading = !failed && isPending;
  const loaded = !failed && !isPending && !!data;

  const itemProps = (tag: TagUsage) => ({
    tag,
    selected: picked.has(tag.id),
    selectable: isAdmin,
    duplicate: dupeIds.has(tag.id),
    onToggle: toggle,
  });

  return (
    <div className="flex w-full flex-col gap-6 pt-2.5">
      <PageHeader
        icon={Tags}
        title="Labels"
        subtitle="Every label people can put on a ticket or a delegation. Merge the ones written more than one way, and clear out the ones nothing uses."
      />

      {failed && <InlineError message="Could not load the labels. Check your connection and try again." onRetry={() => void refetch()} />}

      {loading && <LoadingState view={view} />}

      {loaded && tags.length === 0 && (
        <EmptyState icon={Tags} title="No labels yet" description="Labels are created while raising a ticket or a delegation. They will show up here once someone adds one." />
      )}

      {loaded && tags.length > 0 && (
        <>
          <div className="flex flex-col gap-3">
            <StatusPhoneStrip items={PHONE_ITEMS} counts={counts} active={show} onToggle={toggleShow} label="Labels by use" />
            <div className="hidden sm:block">
              <StatusFigureStats items={SHOW_ITEMS} counts={counts} active={show} onToggle={toggleShow} label="Labels by use" />
            </div>
          </div>

          <DuplicateGroups groups={data.duplicates} busyKey={mergingKey} canMerge={isAdmin} onMerge={(group) => { void mergeGroup(group); }} />

          <section aria-label="Labels" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 basis-56 sm:max-w-80">
                <SearchField value={search} onChange={setSearch} label="Search labels" placeholder="Search labels..." />
              </div>
              {isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={unusedShown.length === 0}
                  onClick={() => setPicked(new Set(unusedShown.map((tag) => tag.id)))}
                  className="h-9 font-display font-semibold max-sm:h-11"
                >
                  <CircleOff size={16} aria-hidden />
                  Select unused ({unusedShown.length})
                </Button>
              )}
              <span className="t-meta font-display tabular-nums text-text-muted max-sm:hidden sm:ml-auto">
                {plural(shown.length, 'label', 'labels')}
              </span>
              <ViewToggle tabs={VIEW_TABS} value={view} onChange={setView} storageKey="view:labels" shortcuts={false} />
            </div>

            {shown.length === 0 && (
              <EmptyState icon={Tags} title="No labels match" description="Try another word, or show every label." action={{ label: 'Show all labels', onClick: clearFilters }} />
            )}

            {shown.length > 0 && view === 'cards' && (
              <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4">
                {shown.map((tag) => <LabelCard key={tag.id} {...itemProps(tag)} />)}
              </ul>
            )}

            {shown.length > 0 && view === 'list' && (
              <div className={LIST_FRAME}>
                <div className="hidden items-center gap-3 bg-surface-hover/60 px-4 py-2 t-meta font-display font-semibold text-text-secondary sm:flex">
                  {isAdmin && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={allPicked ? true : selected.length > 0 ? 'mixed' : false}
                      aria-label="Select every label shown"
                      onClick={() => setPicked(allPicked ? new Set() : new Set(shown.map((tag) => tag.id)))}
                      className="-mx-1 flex size-7 cursor-pointer items-center justify-center rounded-md outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:size-11 pointer-coarse:-mx-3"
                    >
                      <SelectBox selected={allPicked} mixed={selected.length > 0} />
                    </button>
                  )}
                  <span className="flex-1">Label</span>
                  <span className={LIST_COLS.count}>Tickets</span>
                  <span className={LIST_COLS.count}>Delegations</span>
                  <span className={LIST_COLS.status}>Status</span>
                </div>
                <ul className="flex flex-col divide-y divide-border/50">
                  {shown.map((tag) => <LabelRow key={tag.id} {...itemProps(tag)} />)}
                </ul>
              </div>
            )}
          </section>

          {isAdmin && selected.length > 0 && (
            <div
              role="region"
              aria-label="Selected labels"
              className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-500/30 bg-surface px-4 py-3 md:bottom-3"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="t-card font-display font-bold tabular-nums text-text">{selected.length} selected</span>
                {keptCount > 0 && (
                  <span className="t-meta font-display text-text-muted" role="status">
                    {keptCount} still on tickets or delegations, so {keptCount === 1 ? 'it stays' : 'they stay'}. Merge instead.
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())} className="pointer-coarse:h-11">
                  Clear
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={removable.length === 0}
                  isLoading={bulkDelete.isPending}
                  onClick={() => { void removeSelected(); }}
                  className={cn('font-display font-semibold pointer-coarse:h-11')}
                >
                  {!bulkDelete.isPending && <Trash2 size={15} aria-hidden />}
                  Delete ({removable.length})
                </Button>
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
};
