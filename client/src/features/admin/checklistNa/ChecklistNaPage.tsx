import { useCallback, useMemo } from 'react';
import { Ban, Building2, CheckCircle2, CircleOff, ListChecks, ListFilter, MessageSquareOff, MessageSquareText, SearchX, Store, type LucideIcon } from 'lucide-react';
import { Button, COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, LoadIn, PageHeader, PageNav, SelectBar, SlidingTabs } from '../../../components';
import { OptionSection, OptionSegmented } from '../../../components/optionsSheet';
import { usePicked } from '../../../lib/usePicked';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { OrgToolbar } from '../directory/OrgToolbar';
import { useOrgList } from '../directory/useOrgList';
import { usePendingNaChanges, useUpdateNaPolicyMutation } from './hook';
import { NaPlaceCard } from './NaPlaceCard';
import { withPending, type NaChange, type NaPlace, type PlaceKind } from './naPlace';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const KINDS = ['department', 'store'] as const;
const LOOK: Record<PlaceKind, { one: string; plural: string; noun: readonly [string, string]; icon: LucideIcon }> = {
  department: { one: 'department', plural: 'Departments', noun: ['department', 'departments'], icon: Building2 },
  store: { one: 'store', plural: 'Stores', noun: ['store', 'stores'], icon: Store },
};

type RuleFilter = 'all' | 'on' | 'off';
const SORTERS = { name: null };
const matches = (place: NaPlace, needle: string) => place.name.toLowerCase().includes(needle);

type Row = { id: string; name: string; isActive: boolean; checklistNaAllowed?: boolean; checklistNaCommentRequired?: boolean };
const toPlaces = (rows: readonly Row[] | undefined): NaPlace[] => (rows ?? []).filter((r) => r.isActive).map((r) => ({
  id: r.id,
  name: r.name,
  isActive: true,
  naAllowed: r.checklistNaAllowed ?? false,
  commentRequired: r.checklistNaCommentRequired ?? true,
}));

export const ChecklistNaPage = () => {
  const [kind, setKind] = useKeptOnBack<PlaceKind>('kind', 'department');
  const [rule, setRule] = useKeptOnBack<RuleFilter>('rule', 'all');
  const departments = useDepartmentsQuery();
  const stores = useStoresQuery();
  const { mutate, isPending: saving } = useUpdateNaPolicyMutation();
  const pending = usePendingNaChanges();
  const selection = usePicked();

  const saved = useMemo<Record<PlaceKind, NaPlace[]>>(() => ({ department: toPlaces(departments.data), store: toPlaces(stores.data) }), [departments.data, stores.data]);
  const places = useMemo<Record<PlaceKind, NaPlace[]>>(() => ({
    department: saved.department.map((p) => withPending(p, 'department', pending)),
    store: saved.store.map((p) => withPending(p, 'store', pending)),
  }), [saved, pending]);

  const query = kind === 'department' ? departments : stores;
  const look = LOOK[kind];
  const all = places[kind];
  const onCount = all.filter((p) => p.naAllowed).length;
  const list = useOrgList({
    items: useMemo(() => (rule === 'all' ? all : all.filter((p) => p.naAllowed === (rule === 'on'))), [all, rule]),
    matches,
    sorters: SORTERS,
    noun: look.noun,
    scope: { active: rule !== 'all', clear: () => setRule('all'), total: all.length },
  });

  const picked = all.filter((p) => selection.ids.has(p.id)).map((p) => p.id);
  const allShown = list.filtered.length > 0 && list.filtered.every((p) => selection.ids.has(p.id));

  const save = useCallback((ids: string[], change: NaChange) => {
    if (ids.length) mutate({ departmentIds: kind === 'department' ? ids : [], storeIds: kind === 'store' ? ids : [], ...change });
  }, [kind, mutate]);
  const saveOne = useCallback((id: string, change: NaChange) => save([id], change), [save]);

  const switchKind = (next: PlaceKind) => {
    setKind(next);
    selection.stop();
  };

  const renderContent = () => {
    if (query.isPending) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: 9 }, (_, i) => <CompactCardSkeleton key={i} square facts={0} score={false} />)}
      </div>
    );
    if (!query.data) return <InlineError message={`We couldn't load the ${look.noun[1]}. Check your connection and try again.`} onRetry={() => void query.refetch()} />;
    if (all.length === 0) return <EmptyState icon={look.icon} title={`No active ${look.noun[1]}`} description={`Add ${look.noun[1]} on People and teams first.`} />;
    if (list.filtered.length === 0) return (
      <EmptyState icon={SearchX} title={`No ${look.noun[1]} match`} description="Try a different search or clear the filters." action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }} />
    );
    return (
      <LoadIn key={kind} className={COMPACT_GRID}>
        {list.pageItems.map((place) => (
          <NaPlaceCard key={place.id} place={place} icon={look.icon} selected={selection.active ? selection.ids.has(place.id) : undefined} onSelect={selection.toggle} onChange={saveOne} />
        ))}
      </LoadIn>
    );
  };

  const bulkButton = (label: string, icon: LucideIcon, change: NaChange) => {
    const Icon = icon;
    return (
      <Button type="button" variant="outline" size="sm" disabled={saving || picked.length === 0} onClick={() => save(picked, change)}>
        <Icon aria-hidden />
        {label}
      </Button>
    );
  };

  return (
    <div className="flex w-full flex-col gap-3 pt-2.5">
      <PageHeader icon={Ban} title="N/A rules" />

      <OrgToolbar
        before={
          <SlidingTabs
            label="Set the rule by"
            value={kind}
            onChange={switchKind}
            fill="phone"
            className="max-sm:basis-full"
            options={KINDS.map((k) => ({ value: k, label: LOOK[k].plural, shortLabel: k === 'department' ? 'Depts' : undefined, icon: LOOK[k].icon, badge: places[k].filter((p) => p.naAllowed).length }))}
          />
        }
        searchLabel={`Search ${look.noun[1]}`}
        searchPlaceholder={`Search ${look.noun[1]}`}
        {...list.toolbar}
        extra={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={selection.active}
            aria-label={selection.active ? 'Stop picking' : 'Pick several'}
            onClick={selection.active ? selection.stop : selection.start}
            className="h-9 pointer-coarse:h-11 max-sm:size-11 max-sm:p-0"
          >
            <ListChecks aria-hidden />
            <span className="max-sm:hidden">{selection.active ? 'Stop picking' : 'Pick several'}</span>
          </Button>
        }
      >
        <OptionSection label="Rule">
          <OptionSegmented
            options={[
              { value: 'all', label: `All ${all.length}`, icon: ListFilter, tone: 'bg-primary-600' },
              { value: 'on', label: `N/A on ${onCount}`, icon: CheckCircle2, tone: 'bg-success-strong' },
              { value: 'off', label: `N/A off ${all.length - onCount}`, icon: CircleOff, tone: 'bg-solid-muted' },
            ]}
            value={rule}
            onChange={setRule}
          />
        </OptionSection>
      </OrgToolbar>

      {renderContent()}
      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {selection.active ? (
        <SelectBar
          label="Rules for the picked places"
          count={picked.length}
          allShown={allShown}
          busy={saving}
          onToggleAll={() => selection.replace(allShown ? [] : list.filtered.map((p) => p.id))}
          onClose={selection.stop}
          columns={2}
        >
          {bulkButton('N/A on', CheckCircle2, { naAllowed: true })}
          {bulkButton('N/A off', CircleOff, { naAllowed: false })}
          {bulkButton('Must say why', MessageSquareText, { naCommentRequired: true })}
          {bulkButton('No reason', MessageSquareOff, { naCommentRequired: false })}
        </SelectBar>
      ) : (
        <ul className="flex max-w-prose list-disc flex-col gap-1 pl-4 pt-1 t-meta text-text-muted">
          <li>With N/A on, every question on that {look.one}&apos;s checklists can be marked N/A. With it off, only questions set to allow it can.</li>
          <li>If a person&apos;s department and store disagree, &quot;Must say why&quot; wins.</li>
          <li>Open checklists follow the new rule within a minute. Questions already answered stay as they are.</li>
        </ul>
      )}
    </div>
  );
};
