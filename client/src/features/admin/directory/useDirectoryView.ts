import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ViewTab } from '../../../components';

export type DirectoryView = 'cards' | 'table';

export const DIRECTORY_VIEW_TABS: ViewTab<DirectoryView>[] = [
  { key: 'cards', label: 'Cards', icon: LayoutGrid },
  { key: 'table', label: 'Table', icon: Table2, mobileHidden: true },
];

export const useDirectoryView = (): [DirectoryView, (view: DirectoryView) => void] => {
  const [searchParams, setSearchParams] = useSearchParams();
  const view: DirectoryView = searchParams.get('view') === 'table' ? 'table' : 'cards';

  const setView = useCallback((next: DirectoryView) => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      if (next === 'table') params.set('view', 'table');
      else params.delete('view');
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  return [view, setView];
};
