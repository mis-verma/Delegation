import { apiFetch } from './http';

export type Holiday = {
  id: string;
  date: string;
  name: string;
  /** Departments that still work that day, their sub-departments included. Empty means everyone is off. */
  openDepartmentIds: string[];
};

export type NewHoliday = Omit<Holiday, 'id'>;
export type HolidayChange = Omit<Holiday, 'date'>;

export type HolidayPreview = { untouchedRuns: number; startedRuns: number };

export const holidayApi = {
  getByYear: (year: number) =>
    apiFetch<{ success: boolean; data: Holiday[] }>(`/holidays?year=${year}`),

  create: (payload: NewHoliday) =>
    apiFetch<{ success: boolean; data: Holiday; removedRuns: number }>('/holidays', { method: 'POST', body: JSON.stringify(payload) }),

  createMany: (holidays: NewHoliday[]) =>
    apiFetch<{ success: boolean; created: number; skipped: number; removedRuns: number }>('/holidays/bulk', {
      method: 'POST',
      body: JSON.stringify({ holidays }),
    }),

  update: ({ id, ...payload }: HolidayChange) =>
    apiFetch<{ success: boolean; data: Holiday; removedRuns: number }>(`/holidays/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  preview: (date: string, openDepartmentIds: readonly string[]) =>
    apiFetch<{ success: boolean; data: HolidayPreview }>(`/holidays/preview?${new URLSearchParams({ date, open: openDepartmentIds.join(',') })}`).then(r => r.data),

  remove: (id: string) =>
    apiFetch<{ success: boolean; backfilled: boolean }>(`/holidays/${id}`, { method: 'DELETE' }),
};
