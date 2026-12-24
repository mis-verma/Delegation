import { apiFetch } from './http';

export type Department = {
  id: string;
  /** Unique everywhere, with the store in it: "Sales · Rohru". Use it where the store is not on screen. */
  name: string;
  /** The department's own name inside its store: "Sales". */
  shortName: string;
  isActive: boolean;
  storeId: string | null;
  headOptional?: boolean;
  alarmReminders?: boolean;
  checklistNaAllowed?: boolean;
  checklistNaCommentRequired?: boolean;
  checklistGalleryAllowed?: boolean;
  weekOffDays?: number[] | null;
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
  headOptional?: boolean;
  alarmReminders?: boolean;
  checklistNaAllowed?: boolean;
  checklistGalleryAllowed?: boolean;
  weekOffDays?: number[];
}

export type UpdateDepartmentPayload = Partial<Omit<CreateDepartmentPayload, "storeId">> & {
  isActive?: boolean;
  storeId?: string | null;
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

   delete: (id: string) =>
    apiFetch<ApiResponse<{ deleted: boolean }>>(`/departments/${id}` , {method : "DELETE"})

};

