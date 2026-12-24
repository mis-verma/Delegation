import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button, Combobox, DatePicker, InlineError, TimePicker, useConfirm } from '../../../../components';
import {
  FIELD_RING, ImportCard, ImportLegend, ImportNote, ImportPickBar, ImportResult, ImportTable, STEP_SCROLL, StepFooter, blankLabel, matchState, type ImportColumn,
} from '../../../../components/importDialog';
import { plural } from '../../checklistDisplay';
import { useChecklistBulkImportPreviewMutation, useChecklistBulkImportPublishMutation } from '../../hook';
import { checklistBulkImportApi, type BulkImportSummary } from '../../../../api/checklistBulkImport';
import { ImportUploadStep } from './ImportUploadStep';
import { SheetImportModal } from './SheetImportModal';
import { showInStep, type SheetStep } from './sheetSteps';
import {
  ASSIGN_COLUMNS, ASSIGN_FIELDS, assignFieldId, firstUnmatchedField, isGuessed, isUnmatched, parseDateStr, toAssignRow, toDateStr,
  type AssignFieldKey, type AssignRow,
} from './assignImport';

interface ChecklistBulkImportModalProps {
  open: boolean;
  onClose: () => void;
  // Hands the same file to "Create checklists" when none of its checklist names exist yet.
  onCreateInstead?: (file: File) => void;
}

type Option = { value: string; label: string };
type RowChange = (rowIndex: number, patch: Partial<AssignRow>) => void;

const NO_OPTIONS: Record<AssignFieldKey, Option[]> = { checklist: [], store: [], person: [] };
const KEEP_SCHEDULE = { startDate: '', opensTime: '', cutoffTime: '' };

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/** One matched name: red until picked, amber while it is a guess. Redraws only when its own row changes. */
const MatchCell = memo(function MatchCell({ row, field, options, onChange }: {
  row: AssignRow; field: (typeof ASSIGN_FIELDS)[number]; options: Option[]; onChange: RowChange;
}) {
  const value = row[field.value];
  const text = row.raw[field.raw];
  const state = value ? matchState(value, text, row[field.confidence]) : 'fix';
  return (
    <>
      <label htmlFor={assignFieldId(row.rowIndex, field.key)} className="sr-only">{field.label}, row {row.rowIndex + 1}</label>
      <Combobox
        label={field.label}
        id={assignFieldId(row.rowIndex, field.key)}
        value={value}
        onChange={(v) => onChange(row.rowIndex, { [field.value]: v, [field.confidence]: 'exact' })}
        options={options}
        placeholder={blankLabel(text, `Pick a ${field.label.toLowerCase()}`, row[field.confidence])}
        disabled={row.excluded}
        className={FIELD_RING[row.excluded ? 'ok' : state]}
      />
    </>
  );
});

export const ChecklistBulkImportModal = ({ open, onClose, onCreateInstead }: ChecklistBulkImportModalProps) => {
  const [step, setStep] = useState<SheetStep>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<AssignRow[]>([]);
  const [options, setOptions] = useState(NO_OPTIONS);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [schedule, setSchedule] = useState(KEEP_SCHEDULE);
  const [summary, setSummary] = useState<BulkImportSummary | null>(null);
  const confirm = useConfirm();

  const previewMutation = useChecklistBulkImportPreviewMutation();
  const publishMutation = useChecklistBulkImportPublishMutation();

  const close = () => {
    setStep('upload');
    setFile(null);
    setRows([]);
    setWarnings([]);
    setSchedule(KEEP_SCHEDULE);
    setSummary(null);
    previewMutation.reset();
    publishMutation.reset();
    onClose();
  };

  const createInstead = (picked: File) => {
    close();
    onCreateInstead?.(picked);
  };

  const handleFile = (picked: File) => {
    previewMutation.mutate(picked, {
      onSuccess: (data) => {
        if (data.createSheet && onCreateInstead) {
          toast.info('This sheet has questions, so it creates new checklists. Opened Bulk create for you.');
          createInstead(picked);
          return;
        }
        setFile(picked);
        setOptions({
          checklist: data.checklists.map((c) => ({ value: c.id, label: c.name })),
          store: data.stores.map((s) => ({ value: s.id, label: s.name })),
          person: data.users.map((u) => ({ value: u.id, label: u.name ? `${u.name} (${u.email})` : u.email })),
        });
        setRows(data.rows.map(toAssignRow));
        setWarnings(data.warnings);
        setStep('review');
      },
    });
  };

  const updateRow = useCallback<RowChange>((rowIndex, patch) => {
    setRows((prev) => prev.map((r) => (r.rowIndex === rowIndex ? { ...r, ...patch } : r)));
  }, []);

  const columns = useMemo<ImportColumn<AssignRow>[]>(() => ASSIGN_FIELDS.map((field) => ({
    key: field.key,
    label: field.label,
    wide: true,
    className: 'lg:w-1/3 lg:min-w-52',
    render: (row) => <MatchCell row={row} field={field} options={options[field.key]} onChange={updateRow} />,
  })), [options, updateRow]);

  const included = useMemo(() => rows.filter((r) => !r.excluded), [rows]);
  const toFix = useMemo(() => included.filter(isUnmatched).length, [included]);
  const guessed = useMemo(() => included.filter(isGuessed).length, [included]);
  // Not one checklist name matched exactly: the sheet is almost certainly new checklists, not assignments.
  const looksLikeNewChecklists = rows.length > 0 && rows.every((r) => r.checklistConfidence !== 'exact');

  const handlePublish = async () => {
    if (Object.values(schedule).some(Boolean)) {
      const count = new Set(included.map((r) => r.checklistDefinitionId)).size;
      const ok = await confirm({
        title: `Change the schedule of ${plural(count, 'checklist')}?`,
        description: 'The start date and times you set replace the current ones on every checklist in this sheet, including live ones.',
        confirmLabel: 'Change and assign',
      });
      if (!ok) return;
    }
    publishMutation.mutate(
      {
        rows: included.map((r) => ({ checklistDefinitionId: r.checklistDefinitionId, storeId: r.storeId, userId: r.userId })),
        startDate: schedule.startDate ? new Date(schedule.startDate).toISOString() : undefined,
        opensTime: schedule.opensTime || undefined,
        cutoffTime: schedule.cutoffTime || undefined,
      },
      { onSuccess: (data) => { setSummary(data); setStep('done'); } },
    );
  };

  const checklistName = (id: string) => options.checklist.find((c) => c.value === id)?.label ?? id;

  const views: Record<SheetStep, () => { body: ReactNode; footer?: ReactNode }> = {
    upload: () => ({
      body: (
        <ImportUploadStep
          pasteId="assign-import-paste"
          columns={ASSIGN_COLUMNS}
          onFile={handleFile}
          downloadTemplate={checklistBulkImportApi.downloadTemplate}
          reading={previewMutation.isPending}
          error={previewMutation.isError ? errorText(previewMutation.error, "We couldn't read that file. Check the columns and try again.") : null}
        />
      ),
      footer: rows.length > 0 && <StepFooter next={{ label: `Keep the current ${plural(rows.length, 'row')}`, onClick: () => setStep('review'), disabled: previewMutation.isPending }} />,
    }),
    review: () => ({
      body: (
        <div className={STEP_SCROLL}>
          <div className="flex flex-col gap-3">
            {warnings.map((w) => <ImportNote key={w}>{w}</ImportNote>)}
            {looksLikeNewChecklists && onCreateInstead && file && (
              <div className="flex flex-col gap-3 rounded-lg border border-primary-500/40 bg-primary-500/6 p-3 sm:flex-row sm:items-center sm:justify-between dark:bg-primary-500/12">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="t-card font-display font-bold text-text">None of these checklists exist yet</p>
                  <p className="t-meta text-text-secondary">This only adds people to checklists you already have. Create them from this sheet instead?</p>
                </div>
                <Button className="shrink-0 max-sm:h-11" onClick={() => createInstead(file)}>Create checklists instead</Button>
              </div>
            )}
            <ImportPickBar
              picked={included.length}
              total={rows.length}
              issue={toFix > 0 ? { tone: 'fix', text: `${toFix} to match` } : null}
              onPickAll={(on) => setRows((prev) => prev.map((r) => ({ ...r, excluded: !on })))}
            />
            {(toFix > 0 || guessed > 0) && <ImportLegend />}
            <ImportTable
              label="Rows in your sheet"
              columns={columns}
              rows={rows}
              rowKey={(r) => r.rowIndex}
              rowName={(r) => `row ${r.rowIndex + 1}`}
              isPicked={(r) => !r.excluded}
              onPick={(r, on) => updateRow(r.rowIndex, { excluded: !on })}
            />
          </div>
        </div>
      ),
      footer: (
        <StepFooter
          back={{ label: 'Change file', onClick: () => setStep('upload') }}
          next={toFix > 0
            ? { label: `Show what to fix (${toFix})`, onClick: () => showInStep(firstUnmatchedField(rows)) }
            : { label: `Continue (${plural(included.length, 'row')})`, onClick: () => setStep('schedule'), disabled: !included.length }}
          note={!included.length
            ? { tone: 'fix', text: 'Tick at least one row to continue.' }
            : guessed > 0 ? { tone: 'check', text: `${plural(guessed, 'row')} matched by a guess, marked in amber` } : null}
        />
      ),
    }),
    schedule: () => ({
      body: (
        <div className={STEP_SCROLL}>
          <div className="flex flex-col gap-3">
            {publishMutation.isError && <InlineError message={errorText(publishMutation.error, "Couldn't assign this sheet. Try again.")} />}
            <ImportCard id="assign-schedule" title="Change the schedule (optional)">
              <p className="t-meta text-text-muted">Empty keeps each checklist's own schedule. Anything set here replaces it on every checklist in this sheet.</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div role="group" aria-label="Start date" className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
                  <span className="t-label">Start date</span>
                  <DatePicker value={parseDateStr(schedule.startDate)} onChange={(d) => setSchedule((prev) => ({ ...prev, startDate: d ? toDateStr(d) : '' }))} placeholder="Keep" />
                </div>
                <div role="group" aria-label="Opens" className="flex flex-col gap-1.5">
                  <span className="t-label">Opens</span>
                  <TimePicker label="Opens" value={schedule.opensTime} onChange={(opensTime) => setSchedule((prev) => ({ ...prev, opensTime }))} placeholder="Keep" />
                </div>
                <div role="group" aria-label="Closes" className="flex flex-col gap-1.5">
                  <span className="t-label">Closes</span>
                  <TimePicker label="Closes" value={schedule.cutoffTime} onChange={(cutoffTime) => setSchedule((prev) => ({ ...prev, cutoffTime }))} placeholder="Keep" />
                </div>
              </div>
            </ImportCard>
          </div>
        </div>
      ),
      footer: (
        <StepFooter
          back={{ label: 'Back', onClick: () => setStep('review'), disabled: publishMutation.isPending }}
          next={{ label: `Assign ${plural(included.length, 'row')}`, onClick: () => void handlePublish(), isLoading: publishMutation.isPending }}
        />
      ),
    }),
    done: () => ({
      body: summary && (
        <div className={STEP_SCROLL}>
          <ImportResult
            created={summary.updatedDefinitions}
            title={summary.updatedDefinitions ? `${plural(summary.updatedDefinitions, 'checklist')} updated` : 'Nothing was updated'}
            detail={summary.updatedDefinitions ? `Added ${plural(summary.storesAdded, 'store')} and ${summary.assigneesAdded} ${summary.assigneesAdded === 1 ? 'person' : 'people'}.` : undefined}
            failed={summary.failed.map((f) => ({ key: f.definitionId, label: checklistName(f.definitionId), message: f.message }))}
          />
        </div>
      ),
      footer: <StepFooter next={{ label: 'Done', onClick: close }} />,
    }),
  };
  const { body, footer } = views[step]();

  return (
    <SheetImportModal
      open={open}
      onClose={close}
      title="Assign from a sheet"
      description="Add people and stores to checklists you already have."
      step={step}
      hasWork={rows.length > 0 && step !== 'done'}
      saving={publishMutation.isPending}
      footer={footer}
    >
      {body}
    </SheetImportModal>
  );
};
