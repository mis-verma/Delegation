import { useMemo } from 'react';
import type { EntityStatusFilterValue } from '../../../components';
import { useUrlStatus } from '../useUrlStatus';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const PAGE_SIZE = 24;

interface OrgItem {
  id: string;
  name: string;
  isActive: boolean;
}

type Compare<T> = (a: T, b: T) => number;

interface Options<T, K extends string> {
  items: readonly T[];
  matches: (item: T, needle: string) => boolean;
  sorters: Record<K, Compare<T> | null>;
  noun: readonly [one: string, many: string];
  /** A filter the page keeps itself, already applied to the items: it counts as on and clears with the rest. */
  scope?: { active: boolean; clear: () => void; total: number };
}

export const useOrgList = <T extends OrgItem, K extends string>({ items, matches, sorters, noun, scope }: Options<T, K>) => {
  const defaultSort = Object.keys(sorters)[0] as K;
  const [page, setPage] = useKeptOnBack(`${noun[1]}:page`, 1);
  const [status, setStatus] = useUrlStatus();
  const [searchText, setSearchText] = useKeptOnBack(`${noun[1]}:search`, () => new URLSearchParams(window.location.search).get('q') ?? '');
  const [sort, setSort] = useKeptOnBack<K>(`${noun[1]}:sort`, defaultSort);

  const statusCounts = useMemo(() => {
    const active = items.filter((i) => i.isActive).length;
    return { all: items.length, active, inactive: items.length - active };
  }, [items]);

  const filtered = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    const compare = sorters[sort];
    return items
      .filter((i) => (status === 'all' || i.isActive === (status === 'active')) && (!needle || matches(i, needle)))
      .sort((a, b) => (compare?.(a, b) || 0) || a.name.localeCompare(b.name));
  }, [items, status, searchText, sort, sorters, matches]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const firstPage = <V,>(set: (value: V) => void) => (value: V) => {
    set(value);
    setPage(1);
  };

  const count = (n: number) => `${n} ${n === 1 ? noun[0] : noun[1]}`;
  const scoped = scope?.active ?? false;
  const total = scope?.total ?? items.length;
  const narrowed = searchText.trim() !== '' || status !== 'all' || scoped;

  return {
    filtered,
    narrowed,
    pageItems,
    sort,
    changeSort: firstPage(setSort),
    status,
    changeStatus: firstPage<EntityStatusFilterValue>(setStatus),
    statusCounts,
    pageNav: { page: safePage, totalPages, onPageChange: setPage },
    toolbar: {
      searchText,
      onSearchText: firstPage(setSearchText),
      activeCount: Number(status !== 'all') + Number(scoped),
      subtitle: `${filtered.length} of ${count(total)}`,
      showLabel: `Show ${count(filtered.length)}`,
      canReset: status !== 'all' || sort !== defaultSort || scoped,
      onReset: () => { setStatus('all'); setSort(defaultSort); setPage(1); scope?.clear(); },
      resultText: narrowed ? `${filtered.length} of ${count(total)}` : null,
      onClearFilters: () => { setSearchText(''); setStatus('all'); setPage(1); scope?.clear(); },
    },
  };
};
