import { departmentApi } from '../api/departments';

export const ORG_STRUCTURE_STALE_TIME = 5 * 60_000;

export const departmentsQueryOptions = () => ({
  queryKey: ['departments'] as const,
  queryFn: () => departmentApi.getAll().then((r) => r.data),
  staleTime: ORG_STRUCTURE_STALE_TIME,
});
