import { apiFetch } from './http';
import { arrayField, withArrayDefaults, normalizeWith, n } from './normalize';

export type ChecklistTemplateTarget = 'TASK' | 'TICKET';

export type ChecklistTemplateItem = {
  id:                 string;
  label:              string;
  order:              number;
  requiredImageCount: number;
  maxImageCount:      number | null;
  requiresLivePhoto:  boolean;
  defaultAssigneeId:  string | null;
  templateId:         string;
};

export type ChecklistTemplate = {
  id:           string;
  name:         string;
  appliesTo:    ChecklistTemplateTarget;
  departmentId: string | null;
  createdBy:    string;
  items:        ChecklistTemplateItem[];
};

export type ApiResponse<T> = { success: boolean; data: T };

export type CreateChecklistTemplateItemPayload = {
  label:               string;
  order?:              number;
  requiredImageCount?: number;
  maxImageCount?:      number;
  requiresLivePhoto?:  boolean;
  defaultAssigneeId?:  string;
};

export type CreateChecklistTemplatePayload = {
  name:         string;
  appliesTo:    ChecklistTemplateTarget;
  departmentId?: string;
  items?:       CreateChecklistTemplateItemPayload[];
};

export type SavedChecklistTemplateItem = {
  /** Left out for a step that is new. */
  id?:                string;
  label:              string;
  requiredImageCount: number;
  maxImageCount:      number | null;
  requiresLivePhoto:  boolean;
  defaultAssigneeId:  string | null;
};

export type UpdateChecklistTemplatePayload = {
  name?:           string;
  departmentId?:   string | null;
  /** Every step, in order. */
  items?:          SavedChecklistTemplateItem[];
  removedItemIds?: string[];
};

const templateDefaults = withArrayDefaults({ items: arrayField(n.object({}).passthrough()) });
const normalizeTemplate = (raw: unknown) => normalizeWith<ChecklistTemplate>(templateDefaults, raw);

export const checklistTemplateApi = {
  getAll: (appliesTo?: ChecklistTemplateTarget) =>
    apiFetch<ApiResponse<ChecklistTemplate[]>>(`/checklist-templates${appliesTo ? `?appliesTo=${appliesTo}` : ''}`)
      .then((r) => ({ ...r, data: r.data.map(normalizeTemplate) })),

  getOne: (id: string) =>
    apiFetch<ApiResponse<ChecklistTemplate>>(`/checklist-templates/${id}`)
      .then((r) => ({ ...r, data: normalizeTemplate(r.data) })),

  create: (payload: CreateChecklistTemplatePayload) =>
    apiFetch<ApiResponse<ChecklistTemplate>>('/checklist-templates', { method: 'POST', body: JSON.stringify(payload) })
      .then((r) => ({ ...r, data: normalizeTemplate(r.data) })),

  update: (id: string, payload: UpdateChecklistTemplatePayload) =>
    apiFetch<ApiResponse<ChecklistTemplate>>(`/checklist-templates/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      .then((r) => ({ ...r, data: normalizeTemplate(r.data) })),

  delete: (id: string) =>
    apiFetch<ApiResponse<{ deleted: boolean }>>(`/checklist-templates/${id}`, { method: 'DELETE' }),

  applyToTask: (taskId: string, templateId: string) =>
    apiFetch<ApiResponse<unknown>>(`/tasks/${taskId}/checklists/from-template/${templateId}`, { method: 'POST' }),

  applyToTicket: (ticketId: string, templateId: string) =>
    apiFetch<ApiResponse<unknown>>(`/tickets/${ticketId}/checklists/from-template/${templateId}`, { method: 'POST' }),
};