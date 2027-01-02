import { useMemo } from 'react';
import { personOptions } from '../../../components/userMultiSelect/people';
import { departmentOptions } from '../../departments/departmentOptions';
import { useAssignableUsersQuery, useDepartmentsQuery, useStoresQuery } from '../hook';

/** The names and picker rows of stores, departments and people. */
export const useAuditLookups = () => {
  const { data: stores } = useStoresQuery();
  const { data: people } = useAssignableUsersQuery();
  const { data: departments } = useDepartmentsQuery();
  return useMemo(() => {
    const storeNames = new Map((stores ?? []).map((s) => [s.id, s.name]));
    const peopleNames = new Map((people ?? []).map((u) => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()]));
    return {
      pending: !stores || !people,
      storeNames,
      peopleNames,
      departmentNames: new Map((departments ?? []).map((d) => [d.id, d.name])),
      storeOptions: Array.from(storeNames, ([value, label]) => ({ value, label })),
      personOptions: personOptions(people ?? []),
      departmentOptions: departmentOptions(departments ?? [], stores ?? []),
    };
  }, [stores, people, departments]);
};

export type AuditLookups = ReturnType<typeof useAuditLookups>;
