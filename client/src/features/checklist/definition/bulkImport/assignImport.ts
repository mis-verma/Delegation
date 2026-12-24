import type { SheetColumn } from '../../../../components/importDialog';
import type { BulkImportMatchedRow } from '../../../../api/checklistBulkImport';
import type { MatchConfidence } from '../../../../api/matchConfidence';

// Matches HEADER_ALIASES in the server's checklistBulkImport.service.ts.
export const ASSIGN_COLUMNS: readonly SheetColumn[] = [
  { name: 'Checklist Name', required: true, help: 'Name of a checklist you already have' },
  { name: 'Store', required: true, help: 'Store name' },
  { name: 'Person', required: true, help: 'Email or full name' },
  { name: 'Department', required: false, help: 'For reference only' },
];

export type AssignRow = {
  rowIndex: number;
  raw: BulkImportMatchedRow['raw'];
  checklistDefinitionId: string;
  checklistConfidence: MatchConfidence;
  storeId: string;
  storeConfidence: MatchConfidence;
  userId: string;
  userConfidence: MatchConfidence;
  excluded: boolean;
};

export type AssignFieldKey = 'checklist' | 'store' | 'person';

/** One entry per matched column: where its value, confidence and sheet text live on a row. */
export const ASSIGN_FIELDS: readonly {
  key: AssignFieldKey;
  label: string;
  value: 'checklistDefinitionId' | 'storeId' | 'userId';
  confidence: 'checklistConfidence' | 'storeConfidence' | 'userConfidence';
  raw: 'checklistName' | 'storeName' | 'personName';
}[] = [
  { key: 'checklist', label: 'Checklist', value: 'checklistDefinitionId', confidence: 'checklistConfidence', raw: 'checklistName' },
  { key: 'store', label: 'Store', value: 'storeId', confidence: 'storeConfidence', raw: 'storeName' },
  { key: 'person', label: 'Person', value: 'userId', confidence: 'userConfidence', raw: 'personName' },
];

export const toAssignRow = (r: BulkImportMatchedRow): AssignRow => ({
  rowIndex: r.rowIndex,
  raw: r.raw,
  checklistDefinitionId: r.checklistDefinitionId ?? '',
  checklistConfidence: r.checklistMatchConfidence,
  storeId: r.storeId ?? '',
  storeConfidence: r.storeMatchConfidence,
  userId: r.userId ?? '',
  userConfidence: r.userMatchConfidence,
  excluded: false,
});

export const isUnmatched = (r: AssignRow) => ASSIGN_FIELDS.some((f) => !r[f.value]);

export const isGuessed = (r: AssignRow) => ASSIGN_FIELDS.some((f) => r[f.value] && r[f.confidence] === 'fuzzy');

export const assignFieldId = (rowIndex: number, key: AssignFieldKey) => `assign-row-${rowIndex}-${key}`;

/** The first field, in sheet order, that still needs a pick. */
export const firstUnmatchedField = (rows: readonly AssignRow[]): string | null => {
  const row = rows.find((r) => !r.excluded && isUnmatched(r));
  const field = row && ASSIGN_FIELDS.find((f) => !row[f.value]);
  return row && field ? assignFieldId(row.rowIndex, field.key) : null;
};

const pad2 = (n: number) => String(n).padStart(2, '0');
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const parseDateStr = (v: string) => (v ? new Date(`${v}T00:00:00`) : null);
