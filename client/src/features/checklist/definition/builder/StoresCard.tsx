import { useMemo, useState, type ReactNode } from 'react';
import { Search, Store } from 'lucide-react';
import { Button, InlineError, Input, Skeleton } from '../../../../components';
import { useStoresQuery } from '../../hook';
import { BuilderSection } from './BuilderSection';
import { ChoiceTile } from './ChoiceTile';

interface StoresCardProps {
  storeIds: string[];
  onChange: (ids: string[]) => void;
  tone: string;
  quickAdd?: ReactNode;
}

const SEARCH_FROM = 7;

export const StoresCard = ({ storeIds, onChange, tone, quickAdd }: StoresCardProps) => {
  const { data: stores, isPending, isError, refetch } = useStoresQuery();
  const [query, setQuery] = useState('');
  const activeStores = useMemo(() => (stores ?? []).filter((s) => s.isActive !== false), [stores]);
  // A picked store that was switched off or removed since stays in the list, so it can be taken out.
  const listed = useMemo(() => {
    const known = new Set((stores ?? []).map((s) => s.id));
    const inactivePicked = (stores ?? []).filter((s) => s.isActive === false && storeIds.includes(s.id));
    const removedPicked = stores ? storeIds.filter((id) => !known.has(id)) : [];
    const detail = (s: { code?: string | null; address?: string | null }) => [s.code, s.address].filter(Boolean).join(' · ');
    return [
      ...activeStores.map((s) => ({ id: s.id, name: s.name, detail: detail(s) })),
      ...inactivePicked.map((s) => ({ id: s.id, name: `${s.name} (inactive)`, detail: detail(s) })),
      ...removedPicked.map((id) => ({ id, name: 'Removed store', detail: 'Tap to take it off' })),
    ];
  }, [stores, activeStores, storeIds]);
  const needle = query.trim().toLowerCase();
  const visible = needle ? listed.filter((s) => `${s.name} ${s.detail}`.toLowerCase().includes(needle)) : listed;
  const allSelected = activeStores.length > 0 && activeStores.every((s) => storeIds.includes(s.id));
  const toggle = (id: string) => onChange(storeIds.includes(id) ? storeIds.filter((s) => s !== id) : [...storeIds, id]);

  const body = () => {
    if (isPending) {
      return (
        <div className="grid grid-cols-1 gap-2 @lg/step:grid-cols-2 @2xl/step:grid-cols-3" aria-busy="true">
          {['a', 'b', 'c'].map((key) => <Skeleton key={key} className="h-12 rounded-xl" />)}
        </div>
      );
    }
    if (isError) return <InlineError message="We couldn't load the stores." onRetry={() => refetch()} />;
    if (listed.length === 0) return <p className="text-sm text-text-muted">No stores yet. Add the first one below.</p>;
    return (
      <>
        {listed.length >= SEARCH_FROM && (
          <Input
            id="schedule-store-search"
            label="Search stores"
            labelClassName="sr-only"
            icon={Search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stores"
          />
        )}
        {visible.length === 0 ? (
          <p className="text-sm text-text-muted">No store matches “{query.trim()}”.</p>
        ) : (
          <div role="group" aria-label="Stores that run this checklist" className="grid grid-cols-1 gap-2 @lg/step:grid-cols-2 @2xl/step:grid-cols-3">
            {visible.map((store) => (
              <ChoiceTile key={store.id} on={storeIds.includes(store.id)} label={store.name} hint={store.detail || undefined} icon={Store} tone={tone} onClick={() => toggle(store.id)} />
            ))}
          </div>
        )}
      </>
    );
  };

  return (
    <BuilderSection
      title="Stores"
      hint={storeIds.length === 0 ? 'Pick at least one' : `${storeIds.length} of ${Math.max(activeStores.length, storeIds.length)} picked`}
      icon={Store}
      tone={tone}
      aside={activeStores.length > 1 && (
        <Button variant="ghost" size="sm" onClick={() => onChange(allSelected ? [] : activeStores.map((s) => s.id))} className="pointer-coarse:min-h-11">
          {allSelected ? 'Clear all' : 'Select all'}
        </Button>
      )}
    >
      {body()}
      {quickAdd}
    </BuilderSection>
  );
};
