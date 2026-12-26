import { apiFetch, freshToken, refreshAccessToken } from './http';
import { downloadBlob } from '../lib/exportTable';
import type { ChecklistRecurrence, CreateChecklistDefinitionItemPayload } from './checklistDefinitions';
import type { MatchConfidence } from './matchConfidence';

export type ApiResponse<T> = { success: boolean; data: T };


// The question type of one imported row. Mirrors ANSWER_MODES on the server.
// YES_PHOTO_NO_REMARKS is a Yes/No with a photo on Yes and a remark on No, and is the default.
export type AnswerMode =
  | 'YES_PHOTO_NO_REMARKS' | 'YES_NO' | 'PASS_PHOTO_FAIL_REMARKS' | 'PASS_FAIL' | 'CHECKBOX' | 'PHOTO_ONLY' | 'VIDEO' | 'TEXT'
  | 'NUMBER' | 'RATING' | 'DATE_TIME' | 'SIGNATURE' | 'MULTIPLE_CHOICE' | 'DROPDOWN' | 'AUDIT';

export type CreateImportMatchedRow = {
  rowIndex: number;
  raw: { checklistName: string; recurrenceText: string; question: string; personName: string; storeName: string };
  answer: AnswerMode;
  answerUnknown?: boolean;
  options: string[];
  recurrence: ChecklistRecurrence | null;
  personId: string | null;
  personMatchConfidence: MatchConfidence;
  storeId: string | null;
  storeMatchConfidence: MatchConfidence;
};

export type CreateImportGroupPreview = {
  key: string;
  checklistName: string;
  recurrence: ChecklistRecurrence | null;
  isAudit: boolean;
  rowIndexes: number[];
  items: { label: string; answer: AnswerMode; options: string[]; conflict: boolean; audit?: { accessories: string[]; criticalAccessories: string[]; auditUserIds: string[] } }[];
  personIds: string[];
  unmatchedPeople: string[];
  storeIds: string[];
  unmatchedStores: string[];
  opensTime: string | null;
  cutoffTime: string | null;
  lateUntilTime: string | null;
  dueDate: string | null;
  earlyDays: number | null;
  lateDays: number | null;
  staysOpen: boolean | null;
  timeConflict: boolean;
  timeProblems: string[];
};

export type CreateImportPreviewResponse = {
  rows: CreateImportMatchedRow[];
  groups: CreateImportGroupPreview[];
  /** Names in the sheet that a checklist already has, in lower case. */
  existingNames: string[];
  stores: { id: string; name: string }[];
  users: { id: string; name: string; email: string }[];
  warnings: string[];
};

export type CreateImportGroupPayload = {
  name: string;
  recurrence: ChecklistRecurrence;
  isAudit?: boolean;
  storeIds: string[];
  assigneeIds: string[];
  items: { label: string; answer: AnswerMode; options?: string[]; audit?: Partial<CreateChecklistDefinitionItemPayload> }[];
  opensTime?: string;
  cutoffTime?: string;
  lateUntilTime?: string;
  dueDate?: string;
  earlyDays?: number;
  lateDays?: number;
  staysOpen?: boolean;
};

export type CreateImportPublishPayload = {
  groups: CreateImportGroupPayload[];
  startDate?: string;
  responseMode?: 'SHARED' | 'PER_DEPARTMENT' | 'PER_USER';
};

export type CreateImportSummary = {
  created: number;
  /** `index` is the checklist's place in the batch that was sent. */
  failed: { index: number; name: string; message: string }[];
};

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5050';

export const checklistCreateImportApi = {
  downloadTemplate: async () => {
    const send = async (token: string | null) => {
      try {
        return await fetch(`${BASE}/checklist-definitions/create-import/template`, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
      } catch {
        throw new Error('Network error. Check your connection and try again.');
      }
    };
    const token = await freshToken();
    let res = await send(token);
    if (res.status === 401 && token) {
      const fresh = await refreshAccessToken(token);
      if (!fresh) throw new Error('Your session has expired. Sign in again, then download the template.');
      res = await send(fresh);
    }
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.message ?? 'Could not download the template');
    }
    downloadBlob(await res.blob(), 'checklist-create-template.xlsx');
  },

  preview: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch<ApiResponse<CreateImportPreviewResponse>>('/checklist-definitions/create-import/preview', {
      method: 'POST',
      body: formData,
    });
  },

  publish: (payload: CreateImportPublishPayload) =>
    apiFetch<ApiResponse<CreateImportSummary>>('/checklist-definitions/create-import/publish', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
