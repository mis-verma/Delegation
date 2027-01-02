import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import type { EntityStatusFilterValue } from '../../components';
import { changeUrlParams } from '../../lib/changeUrlParams';

export const useUrlStatus = (): [EntityStatusFilterValue, (next: EntityStatusFilterValue) => void] => {
  const [params, setParams] = useSearchParams();
  const raw = params.get('status');
  const value: EntityStatusFilterValue = raw === 'active' || raw === 'inactive' ? raw : 'all';

  const set = useCallback((next: EntityStatusFilterValue) => {
    changeUrlParams(setParams, (params) => {
      if (next === 'all') params.delete('status');
      else params.set('status', next);
    });
  }, [setParams]);

  return [value, set];
};
