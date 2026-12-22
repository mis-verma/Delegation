import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { FilePlus2, UploadCloud } from 'lucide-react';
import { Modal, Button, DatePicker, TimePicker, Combobox, InlineError, useConfirm } from '../../../../components';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { notifyError } from '../../../../lib/queryHelpers';
import { plural } from '../../checklistDisplay';
import {
  useChecklistBulkImportPreviewMutation,
  useChecklistBulkImportPublishMutation,
} from '../../hook';
import { checklistBulkImportApi } from '../../../../api/checklistBulkImport';
import type { BulkImportMatchedRow, BulkImportMatchConfidence, BulkImportSummary } from '../../../../api/checklistBulkImport';
import { ImportUploadStep } from './ImportUploadStep';
import { SheetColumns } from '../../../../components/importDialog';
import { ASSIGN_COLUMNS, ASSIGN_STEPS, parseDateStr, toDateStr } from './assignImport';

interface ChecklistBulkImportModalProps {
  open: boolean;
  onClose: () => void;
  // Hands the same file to "Create checklists" when none of its checklist names exist yet.
  onCreateInstead?: (file: File) => void;
}

type Step = 'upload' | 'review' | 'schedule' | 'done';

type ReviewRow = {
  rowIndex: number;
  raw: BulkImportMatchedRow['raw'];
  checklistDefinitionId: string;
  checklistConfidence: BulkImportMatchConfidence;
  storeId: string;
  storeConfidence: BulkImportMatchConfidence;
  userId: string;
  userConfidence: BulkImportMatchConfidence;
  excluded: boolean;
};

type Option = { value: string; label: string };
type FieldKey = 'checklist' | 'store' | 'person';

/** One entry per matched column: where its value, confidence and sheet text live on a row. */
const FIELDS: readonly {
  key: FieldKey;
  label: string;
  value: 'checklistDefinitionId' | 'storeId' | 'userId';
  confidence: 'checklistConfidence' | 'storeConfidence' | 'userConfidence';
  raw: 'checklistName' | 'storeName' | 'personName';
}[] = [
  { key: 'checklist', label: 'Checklist', value: 'checklistDefinitionId', confidence: 'checklistConfidence', raw: 'checklistName' },
  { key: 'store', label: 'Store', value: 'storeId', confidence: 'storeConfidence', raw: 'storeName' },
  { key: 'person', label: 'Person', value: 'userId', confidence: 'userConfidence', raw: 'personName' },
];

// Same columns for the header row and each data row from `sm` up.
const ROW_GRID = 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_4.5rem] sm:gap-3';

const fieldRing = (value: string, confidence: BulkImportMatchConfidence) =>
  !value ? 'ring-2 ring-danger/40' : confidence === 'fuzzy' ? 'ring-2 ring-warning/40' : '';

const isUnresolved = (r: ReviewRow) => !r.checklistDefinitionId || !r.storeId || !r.userId;

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

interface ReviewRowViewProps {
  row: ReviewRow;
  options: Record<FieldKey, Option[]>;
  onChange: (rowIndex: number, patch: Partial<ReviewRow>) => void;
}

const ReviewRowView = memo(function ReviewRowView({ row, options, onChange }: ReviewRowViewProps) {
  const rowNumber = row.rowIndex + 1;
  return (
    <li className={cn(
      'grid gap-2 rounded-lg border border-border bg-surface p-3 sm:items-center sm:rounded-none sm:border-0 sm:border-b sm:border-border/60 sm:px-3 sm:py-2 sm:last:border-b-0',
      ROW_GRID,
      row.excluded && 'opacity-50',
    )}>
      <div className="flex items-center justify-between gap-2 sm:contents">
        <span className="t-meta font-display font-semibold text-text-muted sm:hidden">Row {rowNumber}</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 px-3 pointer-coarse:h-11 sm:order-last sm:justify-self-end"
          onClick={() => onChange(row.rowIndex, { excluded: !row.excluded })}
          aria-label={row.excluded ? `Include row ${rowNumber}` : `Skip row ${rowNumber}`}
        >
          {row.excluded ? 'Undo' : 'Skip'}
        </Button>
      </div>
      {FIELDS.map((f) => {
        const id = `assign-row-${row.rowIndex}-${f.key}`;
        return (
          <div key={f.key} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-2 sm:block">
            <label htmlFor={id} className="t-label sm:sr-only">
              {f.label}<span className="sr-only"> for row {rowNumber}</span>
            </label>
            <Combobox
              id={id}
              value={row[f.value]}
              onChange={(v) => onChange(row.rowIndex, { [f.value]: v, [f.confidence]: 'exact' })}
              options={options[f.key]}
              placeholder={row.raw[f.raw] || `Pick ${f.label.toLowerCase()}`}
              disabled={row.excluded}
              className={fieldRing(row[f.value], row[f.confidence])}
            />
          </div>
        );
      })}
    </li>
  );
});

const outcomeOf = (s: BulkImportSummary) => {
  if (s.updatedDefinitions === 0 && s.failed.length > 0) return { title: 'Nothing was updated', tone: 'text-danger' };
  if (s.failed.length > 0) return { title: 'Done, with some failures', tone: 'text-warning' };
  return { title: 'All set', tone: 'text-success' };
};

export const ChecklistBulkImportModal = ({ open, onClose, onCreateInstead }: ChecklistBulkImportModalProps) => {
  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [options, setOptions] = useState<Record<FieldKey, Option[]>>({ checklist: [], store: [], person: [] });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [opensTime, setOpensTime] = useState('');
  const [cutoffTime, setCutoffTime] = useState('');
  const [summary, setSummary] = useState<BulkImportSummary | null>(null);
  const [downloading, setDownloading] = useState(false);
  const confirm = useConfirm();

  const previewMutation = useChecklistBulkImportPreviewMutation();
  const publishMutation = useChecklistBulkImportPublishMutation();

  const handleTemplate = async () => {
    setDownloading(true);
    try {
      await checklistBulkImportApi.downloadTemplate();
    } catch (err) {
      notifyError(err, "Couldn't download the template. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  const reset = () => {
    setStep('upload');
    setFile(null);
    setRows([]);
    setWarnings([]);
    setStartDate('');
    setOpensTime('');
    setCutoffTime('');
    setSummary(null);
    previewMutation.reset();
    publishMutation.reset();
  };

  const handleClose = async () => {
    if (publishMutation.isPending) return;
    if (step === 'review' || step === 'schedule') {
      const leave = await confirm({
        title: 'Close this import?',
        description: 'The rows you matched will be lost and you will need to upload the file again.',
        confirmLabel: 'Close',
        cancelLabel: 'Keep working',
        variant: 'danger',
      });
      if (!leave) return;
    }
    reset();
    onClose();
  };

  const handleFile = (picked: File) => {
    previewMutation.mutate(picked, {
      onSuccess: (data) => {
        if (data.createSheet && onCreateInstead) {
          toast.info('This sheet has questions, so it creates new checklists. Opened Create checklists for you.');
          reset();
          onClose();
          onCreateInstead(picked);
          return;
        }
        setFile(picked);
        setOptions({
          checklist: data.checklists.map((c) => ({ value: c.id, label: c.name })),
          store: data.stores.map((s) => ({ value: s.id, label: s.name })),
          person: data.users.map((u) => ({ value: u.id, label: u.name ? `${u.name} (${u.email})` : u.email })),
        });
        setRows(data.rows.map((r) => ({
          rowIndex: r.rowIndex,
          raw: r.raw,
          checklistDefinitionId: r.checklistDefinitionId ?? '',
          checklistConfidence: r.checklistMatchConfidence,
          storeId: r.storeId ?? '',
          storeConfidence: r.storeMatchConfidence,
          userId: r.userId ?? '',
          userConfidence: r.userMatchConfidence,
          excluded: false,
        })));
        setWarnings(data.warnings);
        setStep('review');
      },
    });
  };

  const includedRows = useMemo(() => rows.filter((r) => !r.excluded), [rows]);
  // Not one checklist name matched exactly: the sheet is almost certainly new checklists, not assignments.
  const looksLikeNewChecklists = rows.length > 0 && rows.every((r) => r.checklistConfidence !== 'exact');
  const createInstead = () => {
    if (!file || !onCreateInstead) return;
    reset();
    onClose();
    onCreateInstead(file);
  };
  const unresolvedCount = useMemo(() => includedRows.filter(isUnresolved).length, [includedRows]);
  const blocker = includedRows.length === 0
    ? 'Every row is skipped. Keep at least one.'
    : unresolvedCount > 0 ? `Pick a checklist, store and person for ${plural(unresolvedCount, 'row')}.` : null;

  const updateRow = useCallback((rowIndex: number, patch: Partial<ReviewRow>) => {
    setRows((prev) => prev.map((r) => (r.rowIndex === rowIndex ? { ...r, ...patch } : r)));
  }, []);

  const handlePublish = async () => {
    if (startDate || opensTime || cutoffTime) {
      const count = new Set(includedRows.map((r) => r.checklistDefinitionId)).size;
      const ok = await confirm({
        title: `Change the schedule of ${plural(count, 'checklist')}?`,
        description: 'The start date and times you set replace the current ones on every checklist in this batch, including live ones.',
        confirmLabel: 'Publish',
      });
      if (!ok) return;
    }
    publishMutation.mutate(
      {
        rows: includedRows.map((r) => ({ checklistDefinitionId: r.checklistDefinitionId, storeId: r.storeId, userId: r.userId })),
        startDate: startDate ? new Date(startDate).toISOString() : undefined,
        opensTime: opensTime || undefined,
        cutoffTime: cutoffTime || undefined,
      },
      { onSuccess: (data) => { setSummary(data); setStep('done'); } },
    );
  };

  const outcome = summary && outcomeOf(summary);
  const checklistName = (id: string) => options.checklist.find((c) => c.value === id)?.label ?? id;

  const views: Record<Step, { body: ReactNode; footer?: ReactNode }> = {
    upload: {
      body: (
        <ImportUploadStep
          steps={ASSIGN_STEPS}
          pasteId="assign-import-paste"
          pasteLabel="Paste assignment rows from Excel or Google Sheets, with the header row"
          guide={(
            <section aria-labelledby="assign-guide-title" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
              <h3 id="assign-guide-title" className="t-card font-display font-bold text-text">What goes in the sheet</h3>
              <SheetColumns columns={ASSIGN_COLUMNS} />
            </section>
          )}
          onFile={handleFile}
          onTemplate={() => void handleTemplate()}
          downloading={downloading}
          reading={previewMutation.isPending}
          error={previewMutation.isError ? errorText(previewMutation.error, "We couldn't read that file. Check the columns and try again.") : null}
        />
      ),
    },
    review: {
      body: (
        <div className="flex flex-col gap-3">
          {warnings.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-lg border border-warning/40 bg-warning/5 p-3 t-meta text-warning">
              {warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}
          {looksLikeNewChecklists && onCreateInstead && file && (
            <div className="flex flex-col gap-3 rounded-lg border border-primary-500/30 bg-primary-500/5 p-3 sm:flex-row sm:items-center sm:justify-between dark:bg-primary-500/10">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="t-card font-display font-bold text-text">None of these checklists exist yet</p>
                <p className="t-meta text-text-secondary">
                  This screen only adds people to checklists you already have. To make them from this sheet, with their questions and dates, create them instead.
                </p>
              </div>
              <Button className="h-10 shrink-0 pointer-coarse:h-11" onClick={createInstead}>
                <FilePlus2 size={16} aria-hidden="true" />
                Create checklists instead
              </Button>
            </div>
          )}
          <p className="t-meta font-display text-text-muted">
            {includedRows.length} of {plural(rows.length, 'row')} in
            {unresolvedCount > 0 && <span className="font-semibold text-warning"> · {unresolvedCount} to match</span>}
            <span className="hidden sm:inline"> · outlined fields need a look</span>
          </p>
          <div className="sm:rounded-lg sm:border sm:border-border">
            <div className={cn('hidden border-b border-border bg-surface-hover/50 px-3 py-2 sm:grid', ROW_GRID)} aria-hidden>
              {FIELDS.map((f) => <span key={f.key} className="t-meta font-display font-semibold text-text-muted">{f.label}</span>)}
              <span />
            </div>
            <ul className="flex flex-col gap-2 sm:gap-0">
              {rows.map((row) => (
                <ReviewRowView key={row.rowIndex} row={row} options={options} onChange={updateRow} />
              ))}
            </ul>
          </div>
        </div>
      ),
      footer: (
        <div className="flex w-full flex-col gap-2">
          {blocker && <p className="t-meta font-semibold text-warning sm:text-right">{blocker}</p>}
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" className="h-10 pointer-coarse:h-11" onClick={() => setStep('upload')}>Start over</Button>
            <Button className="h-10 pointer-coarse:h-11" onClick={() => setStep('schedule')} disabled={blocker !== null}>
              <span className="sm:hidden">Continue ({includedRows.length})</span>
              <span className="hidden sm:inline">Continue with {plural(includedRows.length, 'row')}</span>
            </Button>
          </div>
        </div>
      ),
    },
    schedule: {
      body: (
        <div className="flex flex-col gap-3 sm:gap-4">
          {publishMutation.isError && <InlineError message={errorText(publishMutation.error, "Couldn't publish this batch. Try again.")} />}
          <p className="t-meta text-text-muted">
            Optional. Blank keeps each checklist's own schedule.
            <span className="hidden sm:inline"> Anything you set here replaces it on every checklist in this batch.</span>
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div role="group" aria-labelledby="assign-start-label" className="flex flex-col gap-1.5">
              <span id="assign-start-label" className="t-meta font-display font-semibold text-text-secondary">Start date</span>
              <DatePicker value={parseDateStr(startDate)} onChange={(d) => setStartDate(d ? toDateStr(d) : '')} placeholder="Keep" />
            </div>
            <div role="group" aria-labelledby="assign-opens-label" className="flex flex-col gap-1.5">
              <span id="assign-opens-label" className="t-meta font-display font-semibold text-text-secondary">Opens</span>
              <TimePicker value={opensTime} onChange={setOpensTime} placeholder="Keep" />
            </div>
            <div role="group" aria-labelledby="assign-closes-label" className="flex flex-col gap-1.5">
              <span id="assign-closes-label" className="t-meta font-display font-semibold text-text-secondary">Closes</span>
              <TimePicker value={cutoffTime} onChange={setCutoffTime} placeholder="Keep" />
            </div>
          </div>
        </div>
      ),
      footer: (
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="outline" className="h-10 pointer-coarse:h-11" onClick={() => setStep('review')}>Back</Button>
          <Button className="h-10 pointer-coarse:h-11" onClick={handlePublish} isLoading={publishMutation.isPending}>Publish</Button>
        </div>
      ),
    },
    done: {
      body: summary && outcome && (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <p className={cn('t-section font-display font-bold', outcome.tone)}>{outcome.title}</p>
          <p className="t-meta text-text-muted">
            Updated {plural(summary.updatedDefinitions, 'checklist')}, added {plural(summary.storesAdded, 'store')} and {summary.assigneesAdded} {summary.assigneesAdded === 1 ? 'person' : 'people'}.
          </p>
          {summary.failed.length > 0 && (
            <div className="flex w-full max-w-sm flex-col gap-1.5 text-left">
              <p className="t-meta font-display font-semibold text-danger">{plural(summary.failed.length, 'checklist')} failed</p>
              <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto t-meta text-text-muted">
                {summary.failed.map((f) => (
                  <li key={f.definitionId}><span className="font-semibold text-text">{checklistName(f.definitionId)}</span>: {f.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ),
      footer: <Button onClick={() => void handleClose()}>Close</Button>,
    },
  };

  return (
    <Modal hideDescriptionOnPhone
      open={open}
      onClose={handleClose}
      title="Assign from a sheet"
      description="Add people and stores to checklists you already have."
      icon={<UploadCloud size={18} className="text-primary-600" />}
      size="3xl"
      footer={views[step].footer}
    >
      {views[step].body}
    </Modal>
  );
};
