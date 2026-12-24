import { useState } from 'react';
import { CalendarDays, Download } from 'lucide-react';
import { Button, IconChip, PriorityChip, StatusChip } from '../../components';
import { ImportFooter, ImportModal, ImportIssue, ImportNote, ImportPickBar, ImportPickRow, ImportUpload, type SheetColumn } from '../../components/importDialog';
import { downloadBlob, workbookBlob } from '../../lib/exportTable';
import { PRIORITY_MAP } from '../tasks/taskDisplay';
import { dueLabel } from './todoDate';
import { useImportTodosMutation, useTodoImportPreviewMutation } from './hook';
import type { TodoImportPreview, TodoImportRow } from '../../api/todos';

interface TodoImportModalProps {
  onClose: () => void;
}

type Draft = TodoImportRow & { include: boolean; pastDue: boolean };
type Loaded = Omit<TodoImportPreview, 'rows'> & { rows: Draft[]; fileName: string };

const COLUMNS: readonly SheetColumn[] = [
  { name: 'Task', required: true, help: 'One to-do per row' },
  { name: 'Due date', required: false, help: '2026-11-20, 20/11/2026 or 20 Nov' },
  { name: 'Priority', required: false, help: 'Low, Medium or High' },
  { name: 'Done', required: false, help: 'Yes adds it as completed' },
];

const isoDay = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const downloadTemplate = () =>
  downloadBlob(
    workbookBlob([{
      name: 'To-dos',
      rows: [
        ['Task', 'Due date', 'Priority', 'Done'],
        ['Call the supplier about the late order', isoDay(1), 'High', 'No'],
        ['Update the stock sheet', isoDay(3), 'Medium', 'No'],
      ],
    }]),
    'todo-import-template.xlsx',
  );

const warningsOf = (row: Draft): string[] => [
  ...(row.dueInvalid ? [`Couldn't read the date "${row.dueText}". It will have no due date.`] : []),
  ...(!row.priorityMatched ? [`"${row.priorityText}" isn't a priority. It will be Medium.`] : []),
  ...(row.textTooLong ? ['Shortened to 500 characters.'] : []),
];

export const TodoImportModal = ({ onClose }: TodoImportModalProps) => {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const previewMut = useTodoImportPreviewMutation();
  const importMut = useImportTodosMutation();

  const readFile = (file: File) => {
    previewMut.mutate(file, {
      onSuccess: (data) => {
        const now = Date.now();
        setLoaded({
          ...data,
          fileName: file.name,
          rows: data.rows.map((r) => ({ ...r, include: true, pastDue: !!r.dueDate && new Date(r.dueDate).getTime() < now })),
        });
      },
    });
  };

  const rows = loaded?.rows ?? [];
  const chosen = rows.filter((r) => r.include);
  const warned = rows.filter((r) => warningsOf(r).length > 0).length;

  const toggle = (rowIndex: number) =>
    setLoaded((prev) => prev && { ...prev, rows: prev.rows.map((r) => (r.rowIndex === rowIndex ? { ...r, include: !r.include } : r)) });
  const setAll = (include: boolean) =>
    setLoaded((prev) => prev && { ...prev, rows: prev.rows.map((r) => ({ ...r, include })) });

  const submit = () => {
    if (!chosen.length) return;
    importMut.mutate(
      chosen.map((r) => ({ text: r.text, completed: r.completed, dueDate: r.dueDate, priority: r.priority })),
      { onSuccess: onClose },
    );
  };

  return (
    <ImportModal
      onClose={onClose}
      title="Add to-dos from a file"
      description={loaded ? loaded.fileName : 'Upload an Excel (.xlsx) or CSV file. You check every row before anything is added.'}
      step={loaded ? 1 : 0}
      steps={['Add rows', 'Check']}
      size="xl"
      dirty={!!loaded && !importMut.isSuccess}
      footer={loaded ? (
        <ImportFooter
          onBack={() => setLoaded(null)}
          label={chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'to-do' : 'to-dos'}` : 'Pick at least one'}
          onSubmit={submit}
          disabled={!chosen.length}
          isPending={importMut.isPending}
        />
      ) : undefined}
    >
      {!loaded ? (
        <ImportUpload
          onFile={readFile}
          reading={previewMut.isPending}
          limit="up to 500 rows"
          columns={COLUMNS}
          actions={(
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download size={16} aria-hidden="true" />
              Download template
            </Button>
          )}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ImportPickBar
            picked={chosen.length}
            total={rows.length}
            issue={warned > 0 ? { tone: 'check', text: `${warned} need a look` } : null}
            onPickAll={setAll}
          />

          {(loaded.truncated || loaded.skippedEmpty > 0) && (
            <ImportNote>
              {loaded.truncated && 'Only the first 500 rows are shown. Split the file to add the rest. '}
              {loaded.skippedEmpty > 0 && `${loaded.skippedEmpty} ${loaded.skippedEmpty === 1 ? 'row has' : 'rows have'} no task and ${loaded.skippedEmpty === 1 ? 'was' : 'were'} skipped.`}
            </ImportNote>
          )}

          <ul className="flex flex-col gap-2" aria-label="Rows in your file">
            {rows.map((row) => {
              const past = row.pastDue && !row.completed;
              return (
                <ImportPickRow key={row.rowIndex} picked={row.include} onPick={() => toggle(row.rowIndex)}>
                  <span className="line-clamp-2 t-card font-display font-semibold leading-snug break-words text-text">{row.text}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {row.completed
                      ? <StatusChip status="completed" label="Done" />
                      : <PriorityChip meta={PRIORITY_MAP[row.priority]} />}
                    {row.dueDate && (
                      <IconChip icon={CalendarDays} tone={past ? 'bg-danger' : 'bg-primary-700'} label={past ? `Past, ${dueLabel(row.dueDate)}` : dueLabel(row.dueDate)} className={past ? 'border-danger/30' : undefined} labelClassName={past ? 'text-danger' : undefined} />
                    )}
                  </span>
                  {warningsOf(row).map((w) => <ImportIssue key={w} tone="check">{w}</ImportIssue>)}
                </ImportPickRow>
              );
            })}
          </ul>
        </div>
      )}
    </ImportModal>
  );
};
