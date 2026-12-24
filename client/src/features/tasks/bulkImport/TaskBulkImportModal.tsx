import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Combobox } from '../../../components';
import {
  FIELD_RING,
  IMPORT_INPUT,
  ImportFooter,
  ImportModal,
  ImportIssue,
  ImportLabels,
  ImportLegend,
  ImportPickBar,
  ImportResult,
  ImportTable,
  ImportUpload,
  blankLabel,
  matchState,
  requiredState,
  type ImportColumn,
  type SheetColumn,
} from '../../../components/importDialog';
import { cn } from '@/lib/utils';
import { csvBlob, downloadBlob } from '../../../lib/exportTable';
import { useTaskBulkImportPreviewMutation, useTaskBulkImportPublishMutation } from '../hook';
import type {
  TaskBulkImportDateField,
  TaskBulkImportMatchedRow,
  TaskBulkImportPreviewResponse,
  TaskBulkImportSummary,
} from '../../../api/taskBulkImport';
import type { MatchConfidence } from '../../../api/matchConfidence';

interface TaskBulkImportModalProps {
  onClose: () => void;
}

type ReviewRow = {
  rowIndex: number;
  raw: TaskBulkImportMatchedRow['raw'];
  title: string;
  assigneeId: string;
  assigneeConfidence: MatchConfidence;
  departmentId: string;
  departmentConfidence: MatchConfidence;
  priority: 'low' | 'medium' | 'high';
  startDate: TaskBulkImportDateField;
  dueDate: TaskBulkImportDateField;
  tagIds: string[];
  unmatchedLabelNames: string[];
  excluded: boolean;
};

const COLUMNS: readonly SheetColumn[] = [
  { name: 'Title', required: true, help: 'One delegation per row' },
  { name: 'Description', required: false, help: 'What needs to be done' },
  { name: 'Assignee', required: false, help: 'Email or full name' },
  { name: 'Priority', required: false, help: 'Low, Medium or High' },
  { name: 'Start Date', required: false, help: '20/12/2026 or 2026-12-20' },
  { name: 'Due Date', required: false, help: '24/12/2026 or 2026-12-24' },
  { name: 'Department', required: false, help: 'Must match an existing department' },
  { name: 'Labels', required: false, help: 'Separate with commas' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const downloadTemplate = () => downloadBlob(csvBlob([COLUMNS.map((c) => c.name)]), 'delegation-import-template.csv');

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const toReviewRow = (r: TaskBulkImportMatchedRow): ReviewRow => ({
  rowIndex: r.rowIndex,
  raw: r.raw,
  title: r.raw.title,
  assigneeId: r.assigneeId ?? '',
  assigneeConfidence: r.assigneeMatchConfidence,
  departmentId: r.departmentId ?? '',
  departmentConfidence: r.departmentMatchConfidence,
  priority: r.priority,
  startDate: r.startDate,
  dueDate: r.dueDate,
  tagIds: r.tagIds,
  unmatchedLabelNames: r.unmatchedLabelNames,
  excluded: false,
});

const isRowResolved = (r: ReviewRow) =>
  !!r.title.trim()
  && (!r.raw.assigneeName || !!r.assigneeId)
  && (!r.raw.departmentName || !!r.departmentId)
  && r.startDate.valid
  && r.dueDate.valid;

const DateCell = ({ date }: { date: TaskBulkImportDateField }) => {
  if (date.iso) return <span className="whitespace-nowrap text-text lg:py-2.5">{formatDate(date.iso)}</span>;
  if (date.raw) return <ImportIssue tone="fix">Can't read "{date.raw}"</ImportIssue>;
  return <span className="text-text-muted lg:py-2.5">None</span>;
};

export const TaskBulkImportModal = ({ onClose }: TaskBulkImportModalProps) => {
  const [lists, setLists] = useState<Omit<TaskBulkImportPreviewResponse, 'rows'> | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [summary, setSummary] = useState<TaskBulkImportSummary | null>(null);
  const previewMutation = useTaskBulkImportPreviewMutation();
  const publishMutation = useTaskBulkImportPublishMutation();

  const assigneeOptions = useMemo(() => (lists?.assignableUsers ?? []).map((u) => ({ value: u.id, label: `${u.name} (${u.email})` })), [lists]);
  const departmentOptions = useMemo(() => (lists?.departments ?? []).map((d) => ({ value: d.id, label: d.name })), [lists]);
  const tagNameById = useMemo(() => new Map((lists?.tags ?? []).map((t) => [t.id, t.name])), [lists]);

  const handleFile = (file: File) => {
    previewMutation.mutate(file, {
      onSuccess: ({ rows: read, ...rest }) => {
        setLists(rest);
        setRows(read.map(toReviewRow));
      },
    });
  };

  const includedRows = rows.filter((r) => !r.excluded);
  const unresolvedCount = includedRows.filter((r) => !isRowResolved(r)).length;
  const canPublish = includedRows.length > 0 && unresolvedCount === 0;

  const updateRow = (rowIndex: number, patch: Partial<ReviewRow>) =>
    setRows((prev) => prev.map((r) => (r.rowIndex === rowIndex ? { ...r, ...patch } : r)));

  const handlePublish = () => {
    publishMutation.mutate(
      {
        rows: includedRows.map((r) => ({
          rowIndex: r.rowIndex,
          title: r.title.trim(),
          description: r.raw.description?.trim() || undefined,
          assigneeId: r.assigneeId || undefined,
          priority: r.priority,
          startDate: r.startDate.iso ?? undefined,
          dueDate: r.dueDate.iso ?? undefined,
          departmentId: r.departmentId || undefined,
          tagIds: r.tagIds.length ? r.tagIds : undefined,
        })),
      },
      { onSuccess: setSummary },
    );
  };

  const columns: ImportColumn<ReviewRow>[] = [
    {
      key: 'title',
      label: 'Title',
      wide: true,
      className: 'lg:min-w-44',
      render: (row) => (
        <input
          value={row.title}
          onChange={(e) => updateRow(row.rowIndex, { title: e.target.value })}
          disabled={row.excluded}
          placeholder="Title"
          aria-label={`Title, row ${row.rowIndex}`}
          className={cn(IMPORT_INPUT, FIELD_RING[requiredState(row.title)])}
        />
      ),
    },
    {
      key: 'assignee',
      label: 'Assignee',
      wide: true,
      className: 'lg:min-w-48',
      render: (row) => (
        <Combobox
          label="Assignee"
          value={row.assigneeId}
          onChange={(v) => updateRow(row.rowIndex, { assigneeId: v, assigneeConfidence: 'exact' })}
          options={assigneeOptions}
          emptyOptionLabel={blankLabel(row.raw.assigneeName, 'Unassigned', row.assigneeConfidence)}
          placeholder={blankLabel(row.raw.assigneeName, 'Unassigned', row.assigneeConfidence)}
          disabled={row.excluded}
          className={FIELD_RING[matchState(row.assigneeId, row.raw.assigneeName, row.assigneeConfidence)]}
        />
      ),
    },
    {
      key: 'department',
      label: 'Department',
      className: 'lg:min-w-40',
      render: (row) => (
        <Combobox
          label="Department"
          value={row.departmentId}
          onChange={(v) => updateRow(row.rowIndex, { departmentId: v, departmentConfidence: 'exact' })}
          options={departmentOptions}
          emptyOptionLabel={blankLabel(row.raw.departmentName, 'No department', row.departmentConfidence)}
          placeholder={blankLabel(row.raw.departmentName, 'No department', row.departmentConfidence)}
          disabled={row.excluded}
          className={FIELD_RING[matchState(row.departmentId, row.raw.departmentName, row.departmentConfidence)]}
        />
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      className: 'lg:min-w-28',
      render: (row) => (
        <Combobox
          label="Priority"
          value={row.priority}
          onChange={(v) => updateRow(row.rowIndex, { priority: v as ReviewRow['priority'] })}
          options={PRIORITY_OPTIONS}
          disabled={row.excluded}
        />
      ),
    },
    { key: 'start', label: 'Start', render: (row) => <DateCell date={row.startDate} /> },
    { key: 'due', label: 'Due', render: (row) => <DateCell date={row.dueDate} /> },
    {
      key: 'labels',
      label: 'Labels',
      wide: true,
      className: 'lg:min-w-24 lg:max-w-44',
      render: (row) => (
        <ImportLabels names={row.tagIds.map((id) => tagNameById.get(id)).filter((n): n is string => !!n)} unmatched={row.unmatchedLabelNames} />
      ),
    },
  ];

  const blocker = includedRows.length === 0
    ? 'Every row is left out. Pick at least one to continue.'
    : `Fix or untick ${unresolvedCount} ${unresolvedCount === 1 ? 'row' : 'rows'} to continue.`;

  const reviewFooter = lists ? (
    <ImportFooter
      onBack={() => setLists(null)}
      label={`Create ${includedRows.length || ''} ${includedRows.length === 1 ? 'delegation' : 'delegations'}`}
      onSubmit={handlePublish}
      disabled={!canPublish}
      isPending={publishMutation.isPending}
      blocker={canPublish ? null : blocker}
    />
  ) : undefined;

  return (
    <ImportModal
      onClose={onClose}
      title="Bulk import delegations"
      description="Upload a file to create many delegations at once."
      step={summary ? 2 : lists ? 1 : 0}
      dirty={!!lists && !summary}
      footer={summary ? <Button onClick={onClose} className="max-sm:h-11 max-sm:w-full">Done</Button> : reviewFooter}
    >
      {!lists && (
        <ImportUpload
          onFile={handleFile}
          reading={previewMutation.isPending}
          columns={COLUMNS}
          actions={(
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download size={16} aria-hidden="true" />
              Download template
            </Button>
          )}
        />
      )}

      {lists && !summary && (
        <div className="flex flex-col gap-3">
          <ImportPickBar
            picked={includedRows.length}
            total={rows.length}
            issue={unresolvedCount > 0 ? { tone: 'fix', text: `${unresolvedCount} to fix` } : null}
            onPickAll={(picked) => setRows((prev) => prev.map((r) => ({ ...r, excluded: !picked })))}
          />
          <ImportLegend />
          <ImportTable
            label="Delegations in your file"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.rowIndex}
            rowName={(r) => r.title || `row ${r.rowIndex}`}
            isPicked={(r) => !r.excluded}
            onPick={(r, picked) => updateRow(r.rowIndex, { excluded: !picked })}
          />
        </div>
      )}

      {summary && (
        <ImportResult
          created={summary.created}
          title={`${summary.created} ${summary.created === 1 ? 'delegation' : 'delegations'} created`}
          failed={summary.failed.map((f) => ({ key: f.rowIndex, label: `Row ${f.rowIndex}`, message: f.message }))}
        />
      )}
    </ImportModal>
  );
};
