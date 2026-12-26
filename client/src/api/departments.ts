import { apiFetch } from './http';

/** What someone does in a department, like Cashier. */
export type Occupation = { id: string; name: string };

/** An id keeps the people who have it when the name changes; without one it is new. */
export type OccupationDraft = { id?: string; name: string };

export type Department = {
  id: string;
  /** Unique everywhere, with the store in it: "Sales · Rohru", "Sales › Gold · Rohru". Use it where the store is not on screen. */
  name: string;
  /** The department's own name: "Sales", or "Gold" for the sub-department of Sales. */
  shortName: string;
  isActive: boolean;
  storeId: string | null;
  /** The department this one sits inside; none for a main department. */
  parentId?: string | null;
  /** The department in any store it reports to: that head approves its checklists, and its score counts there. */
  reportsToId?: string | null;
  headOptional?: boolean;
  alarmReminders?: boolean;
  checklistNaAllowed?: boolean;
  checklistNaCommentRequired?: boolean;
  checklistGalleryAllowed?: boolean;
  weekOffDays?: number[] | null;
  /** Its own list, A-Z. People in a sub-department can also have one from the department around it. */
  occupations?: Occupation[];
};

export type ApiResponse<T> = { success: boolean; data: T };

export type PaginatedResponse<T> = {
  success: boolean;
  data:    T[];
  meta:    { page: number; limit: number; total: number; totalPages: number; hasNext: boolean };
};

export type CreateDepartmentPayload = {
  /** The department's own name; the server adds the store. */
  name: string;
  storeId?: string;
  /** Its store then comes from this department. */
  parentId?: string;
  reportsToId?: string;
  headOptional?: boolean;
  alarmReminders?: boolean;
  checklistNaAllowed?: boolean;
  checklistGalleryAllowed?: boolean;
  weekOffDays?: number[];
  /** The whole list: what is left out is removed. */
  occupations?: OccupationDraft[];
}

export type UpdateDepartmentPayload = Partial<Omit<CreateDepartmentPayload, "storeId" | "parentId" | "reportsToId">> & {
  isActive?: boolean;
  storeId?: string | null;
  parentId?: string | null;
  reportsToId?: string | null;
  headOptional?: boolean;
};

export const departmentApi = {
  getAll: () => apiFetch<ApiResponse<Department[]>>('/departments'),

  withActiveHead: () => apiFetch<ApiResponse<string[]>>('/departments/with-active-head'),

  getPage: (page = 1, limit = 20) =>
    apiFetch<PaginatedResponse<Department>>(`/departments?page=${page}&limit=${limit}`),

  create: (payload: CreateDepartmentPayload) =>
    apiFetch<ApiResponse<Department>>('/departments', { method: "POST", body: JSON.stringify(payload) }),

  update: (id: string, payload: UpdateDepartmentPayload) =>
    apiFetch<ApiResponse<Department>>(`/departments/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),

  addOccupation: (id: string, name: string) =>
    apiFetch<ApiResponse<Occupation>>(`/departments/${id}/occupations`, { method: 'POST', body: JSON.stringify({ name }) }),

   delete: (id: string) =>
    apiFetch<ApiResponse<{ deleted: boolean }>>(`/departments/${id}` , {method : "DELETE"})

};

