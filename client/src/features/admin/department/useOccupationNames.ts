import { useMemo } from 'react';
import { occupationNames } from '../../departments/occupations';
import { useDepartmentsQuery } from '../hook';

export const useOccupationNames = (): ReadonlyMap<string, string> => {
  const { data: departments } = useDepartmentsQuery();
  return useMemo(() => occupationNames(departments ?? []), [departments]);
};
