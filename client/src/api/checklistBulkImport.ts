import { apiFetch, freshToken, refreshAccessToken } from './http';
import { downloadBlob } from '../lib/exportTable';
import type { MatchConfidence } from './matchConfidence';

export type ApiResponse<T> = { success: boolean; data: T };


export type BulkImportMatchedRow = {
  rowIndex: number;
  raw: { checklistName: string; storeName: string; personName: string; department?: string };
  checklistDefinitionId: string | null;
  checklistMatchConfidence: MatchConfidence;
  storeId: string | null;
  storeMatchConfidence: MatchConfidence;
  userId: string | null;
  userMatchConfidence: MatchConfidence;
};

export type BulkImportPreviewResponse = {
  rows: BulkImportMatchedRow[];
  checklists: { id: string; name: string }[];
  stores: { id: string; name: string }[];
  users: { id: string; name: string; email: string }[];
  warnings: string[];
  // The sheet has a Question column, so it is a Create checklists sheet sent to the wrong screen.
  createSheet?: boolean;
};

export type BulkImportApplyRow = { checklistDefinitionId: string; storeId: string; userId: string };

export type BulkImportPublishPayload = {
  rows: BulkImportApplyRow[];
  startDate?: string;
  opensTime?: string;
  cutoffTime?: string;
};

export type BulkImportSummary = {
  updatedDefinitions: number;
  storesAdded: number;
  assigneesAdded: number;
  failed: { definitionId: string; message: string }[];
};

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5050';

export const checklistBulkImportApi = {
  downloadTemplate: async () => {
    const send = async (token: string | null) => {
      try {
        return await fetch(`${BASE}/checklist-definitions/bulk-import/template`, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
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
    downloadBlob(await res.blob(), 'checklist-import-template.xlsx');
  },

  preview: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch<ApiResponse<BulkImportPreviewResponse>>('/checklist-definitions/bulk-import/preview', {
      method: 'POST',
      body: formData,
    });
  },

  publish: (payload: BulkImportPublishPayload) =>
    apiFetch<ApiResponse<BulkImportSummary>>('/checklist-definitions/bulk-import/publish', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
