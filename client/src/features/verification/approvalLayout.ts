import { useState } from 'react';
import type { ViewTab } from '../../components';

export type ApprovalLayout = 'cards' | 'table';

export const RESPONSE_LAYOUTS: ViewTab<ApprovalLayout>[] = [
  { key: 'cards', label: 'Cards' },
  { key: 'table', label: 'Table' },
];

/** The checklists already read as one line each on a phone, so the table is for wider screens. */
export const BOARD_LAYOUTS: ViewTab<ApprovalLayout>[] = [
  { key: 'cards', label: 'Cards' },
  { key: 'table', label: 'Table', mobileHidden: true },
];

const saved = (key: string): ApprovalLayout => {
  try { return window.localStorage.getItem(key) === 'table' ? 'table' : 'cards'; } catch { return 'cards'; }
};

/** Admin, PC and department heads keep one choice for the checklists and one for the responses. */
export const LAYOUT_KEY = { board: 'view:approval-checklists', responses: 'view:approval-responses' } as const;

/** The layout picked last time. ViewToggle saves it under the same key. */
export const useApprovalLayout = (page: keyof typeof LAYOUT_KEY) => useState<ApprovalLayout>(() => saved(LAYOUT_KEY[page]));
