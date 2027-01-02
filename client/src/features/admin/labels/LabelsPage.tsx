import { useCallback, useMemo, useState } from 'react';
import { CircleCheck, CircleOff, ListChecks, Merge, Plus, Tags, Trash2, X } from 'lucide-react';
import { Button, EmptyState, InlineError, PageHeader, SearchField, Skeleton, StatTiles, ViewToggle, useConfirm, type StatTileItem, type ViewTab } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useBulkDeleteTagsMutation, useMergeTagsMutation, useTagCleanupQuery } from '../../tags/hook';
import type { TagDuplicateGroup, TagUsage } from '../../../api/tags';
import { DuplicateGroups } from './DuplicateGroups';
import { LabelCard } from './LabelCard';
import { LabelFormModal } from './LabelFormModal';
import { LabelRow } from './LabelRow';
import { SelectBox } from './labelParts';
import type { LabelItemProps } from './labelItem';
import { LIST_COLS, USAGE_KINDS, isUnused, plural } from './labelUsage';
import { useViewSwap } from '@/lib/useViewSwap';
import { CARD_CLASS } from '@/components/card';
import { STICKY_BAR } from '@/components/selectBar/stickyBar';
import { cn } from '@/lib/utils';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

type LabelView = 'cards' | 'list';
type Show = 'all' | 'used' | 'unused' | 'dupes';

const VIEW_TABS: ViewTab<LabelView>[] = [
  { key: 'cards', label: 'Cards' },
  { key: 'list', label: 'List' },
];

const SHOW_TILES: readonly (Pick<StatTileItem, 'label' | 'short' | 'icon' | 'tone'> & { key: Show })[] = [
  { key: 'all', label: 'All labels', short: 'All', icon: Tags, tone: 'primary' },
  { key: 'used', label: 'In use', icon: CircleCheck, tone: 'success' },
  { key: 'unused', label: 'Not used', short: 'Unused', icon: CircleOff, tone: 'quiet' },
  { key: 'dupes', label: 'Spelled 2 ways', short: 'Doubles', icon: Merge, tone: 'danger' },
];

/** null: closed. "new": an empty form. */
type Editing = TagUsage | 'new' | null;

const EMPTY_PICK: ReadonlySet<string> = new Set();
const showMatches = (tag: TagUsage, show: Show, dupeIds: ReadonlySet<string>) => {
  if (show === 'used') return !isUnused(tag);
  if (show === 'unused') return isUnused(tag);
  if (show === 'dupes') return dupeIds.has(tag.id);
  return true;
};

const CARD_GRID = 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';
const LIST_FRAME = `${CARD_CLASS} flex flex-col divide-y divide-border/60 overflow-hidden`;

const LoadingState = ({ view }: { view: LabelView }) => (
  view === 'cards' ? (
    <div aria-busy="true" className={CARD_GRID}>
      {Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-13 rounded-xl" />)}
    </div>
  ) : (
    <div aria-busy="true" className={LIST_FRAME}>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 px-3 sm:min-h-12 sm:px-4">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
      ))}
    </div>
  )
);

export const LabelsPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canEdit = isAdmin || user?.role === 'PC';
  const confirm = useConfirm();
  const { data, isPending, isError, refetch } = useTagCleanupQuery();
  const bulkDelete = useBulkDeleteTagsMutation();
  const merge = useMergeTagsMutation();
  const [view, setView] = useState<LabelView>('cards');
  const { stageRef, swapView } = useViewSwap(view, setView);
  const [show, setShow] = useKeptOnBack<Show>('show', 'all');
  const [search, setSearch] = useKeptOnBack('search', '');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState(EMPTY_PICK);
  const [editing, setEditing] = useState<Editing>(null);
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
  const open = useCallback((tag: TagUsage) => { if (canEdit) setEditing(tag); }, [canEdit]);
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(EMPTY_PICK);
  };
  const clearFilters = () => {
    setSearch('');
    setShow('all');
  };

  const removeLabels = async (labels: TagUsage[], keptCount = 0) => {
    const ok = await confirm({
      title: `Delete ${plural(labels.length, 'label', 'labels')}?`,
      description: `${labels.map((tag) => tag.name).join(', ')}. ${keptCount > 0 ? `${keptCount} more stay, because they are still used. ` : ''}This can't be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    bulkDelete.mutate(labels.map((tag) => tag.id), {
      onSuccess: () => {
        stopSelecting();
        setEditing(null);
      },
    });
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
  const tiles: StatTileItem[] = SHOW_TILES.map((tile) => ({
    ...tile,
    value: counts[tile.key],
    alert: tile.key === 'dupes' && counts.dupes > 0,
    pressed: show === tile.key,
    onSelect: () => setShow((prev) => (prev === tile.key ? 'all' : tile.key)),
  }));

  const itemProps = (tag: TagUsage): LabelItemProps => ({
    tag,
    selected: selecting && picked.has(tag.id),
    selecting,
    duplicate: dupeIds.has(tag.id),
    onToggle: toggle,
    onOpen: open,
  });

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader icon={Tags} title="Labels" />

      {failed && <InlineError message="Could not load the labels. Check your connection and try again." onRetry={() => void refetch()} />}

      {!failed && <StatTiles items={tiles} label="Labels by use" isLoading={isPending} />}

      {!failed && isPending && <LoadingState view={view} />}

      {data && tags.length === 0 && (
        <EmptyState
          icon={Tags}
          title="No labels yet"
          description="Make the first one, then add it to tickets, delegations and to-dos."
          action={canEdit ? { label: 'New label', onClick: () => setEditing('new') } : undefined}
        />
      )}

      {data && tags.length > 0 && (
        <>
          <DuplicateGroups groups={data.duplicates} busyKey={mergingKey} canMerge={isAdmin} onMerge={(group) => { void mergeGroup(group); }} />

          <section aria-label="Labels" className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 sm:max-w-80">
                <SearchField value={search} onChange={setSearch} label="Search labels" placeholder="Search labels..." />
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                {isAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={selecting ? stopSelecting : () => setSelecting(true)}
                    aria-label={selecting ? 'Stop selecting' : 'Select labels'}
                    className="h-9 font-display font-semibold max-sm:size-11 max-sm:p-0"
                  >
                    {selecting ? <X aria-hidden /> : <ListChecks aria-hidden />}
                    <span className="max-sm:hidden">{selecting ? 'Cancel' : 'Select'}</span>
                  </Button>
                )}
                <div className="max-sm:hidden">
                  <ViewToggle tabs={VIEW_TABS} value={view} onChange={swapView} storageKey="view:labels" shortcuts={false} iconOnly />
                </div>
                {canEdit && (
                  <Button variant="primary" size="sm" onClick={() => setEditing('new')} aria-label="New label" className="h-9 font-display font-semibold max-sm:size-11 max-sm:p-0">
                    <Plus aria-hidden />
                    <span className="max-sm:hidden">New label</span>
                  </Button>
                )}
              </div>
            </div>

            {shown.length === 0 && (
              <EmptyState icon={Tags} title="No labels match" description="Try another word, or show every label." action={{ label: 'Show all labels', onClick: clearFilters }} />
            )}

            <div ref={stageRef} className="relative empty:hidden">
              {shown.length > 0 && view === 'cards' && (
                <ul className={CARD_GRID}>
                  {shown.map((tag) => <LabelCard key={tag.id} {...itemProps(tag)} />)}
                </ul>
              )}

              {shown.length > 0 && view === 'list' && (
                <div className={LIST_FRAME}>
                  <div className="hidden items-center gap-3 bg-surface-hover/60 px-4 py-2 t-meta font-display font-semibold text-text-secondary sm:flex">
                    <span className="flex-1">Label</span>
                    {USAGE_KINDS.map(({ key, heading }) => <span key={key} className={LIST_COLS.count}>{heading}</span>)}
                    <span className={LIST_COLS.status}>Status</span>
                  </div>
                  <ul className="flex flex-col divide-y divide-border/60">
                    {shown.map((tag) => <LabelRow key={tag.id} {...itemProps(tag)} />)}
                  </ul>
                </div>
              )}
            </div>
          </section>

          {selecting && (
            <div
              role="region"
              aria-label="Selected labels"
              className={cn(STICKY_BAR, 'gap-x-3 gap-y-2 px-3 py-2 sm:px-4')}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={allPicked ? true : selected.length > 0 ? 'mixed' : false}
                onClick={() => setPicked(allPicked ? EMPTY_PICK : new Set(shown.map((tag) => tag.id)))}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold tabular-nums text-text outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11"
              >
                <SelectBox selected={allPicked} mixed={selected.length > 0} />
                {selected.length > 0 ? `${selected.length} selected` : 'Select all'}
              </button>
              {keptCount > 0 && (
                <span className="t-meta text-text-muted max-sm:order-last max-sm:w-full" role="status">
                  {keptCount} still used, so {keptCount === 1 ? 'it stays' : 'they stay'}.
                </span>
              )}
              <span className="ml-auto flex items-center gap-2">
                {unusedShown.length > 0 && (
                  <Button variant="outline" size="sm" onClick={() => setPicked(new Set(unusedShown.map((tag) => tag.id)))} className="font-display font-semibold pointer-coarse:h-11">
                    Unused ({unusedShown.length})
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  disabled={removable.length === 0}
                  isLoading={bulkDelete.isPending}
                  onClick={() => { void removeLabels(removable, keptCount); }}
                  className="font-display font-semibold pointer-coarse:h-11"
                >
                  {!bulkDelete.isPending && <Trash2 aria-hidden />}
                  Delete{removable.length > 0 && ` (${removable.length})`}
                </Button>
              </span>
            </div>
          )}
        </>
      )}

      {editing && (
        <LabelFormModal
          tag={editing === 'new' ? undefined : editing}
          tags={tags}
          onDelete={isAdmin && editing !== 'new' && isUnused(editing) ? () => { void removeLabels([editing]); } : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};
