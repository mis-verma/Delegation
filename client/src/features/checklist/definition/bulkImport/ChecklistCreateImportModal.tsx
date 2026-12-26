import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { StepFooter } from '../../../../components/importDialog';
import { useMediaQuery } from '../../../../lib/useMediaQuery';
import { useStoresQuery } from '../../../tickets/hook';
import { useChecklistCreateImportPreviewMutation, useChecklistCreateImportPublishMutation } from '../../hook';
import { checklistCreateImportApi, type CreateImportPreviewResponse, type CreateImportSummary } from '../../../../api/checklistCreateImport';
import { ImportUploadStep } from './ImportUploadStep';
import { QuestionTypesGuide } from './QuestionTypesGuide';
import { SheetImportModal } from './SheetImportModal';
import { showInStep, type SheetStep } from './sheetSteps';
import { CreateImportReviewStep } from './CreateImportReviewStep';
import { CreateImportDoneStep, CreateImportScheduleStep } from './CreateImportFinishSteps';
import { ISSUES_ID } from './CreateImportEditor';
import { TEMPLATE_COLUMNS } from './answerTypes';
import type { ReviewActions } from './reviewActions';
import {
  DEFAULT_SCHEDULE, MAX_BATCH, clearChecks, countProofChanges, failedGroups, groupChecks, groupProblems, nextToFix, patchGroup, plural, removeItem, setAnswer, setAudit,
  setLabel, setOptions, setProof, timesProblem, toEditableGroups, toPublishPayload, usesBatchTimes, type EditableGroup, type ScheduleState,
} from './createImportModel';

interface ChecklistCreateImportModalProps {
  open: boolean;
  onClose: () => void;
  // A file already picked elsewhere (the assign screen); it is read as soon as the modal opens.
  initialFile?: File | null;
}

type Sheet = Pick<CreateImportPreviewResponse, 'stores' | 'warnings'>;

const EMPTY_SHEET: Sheet = { stores: [], warnings: [] };

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

const batchBlocker = (included: number): string | null => {
  if (included === 0) return 'Tick at least one checklist to continue.';
  return included > MAX_BATCH ? `Up to ${MAX_BATCH} checklists at a time. Untick ${included - MAX_BATCH}.` : null;
};

export const ChecklistCreateImportModal = ({ open, onClose, initialFile }: ChecklistCreateImportModalProps) => {
  const wide = useMediaQuery('(min-width: 1024px)');
  const [step, setStep] = useState<SheetStep>('upload');
  const [sheet, setSheet] = useState<Sheet>(EMPTY_SHEET);
  const [groups, setGroups] = useState<EditableGroup[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleState>(DEFAULT_SCHEDULE);
  const [summary, setSummary] = useState<CreateImportSummary | null>(null);

  const { data: liveStores } = useStoresQuery();
  const previewMutation = useChecklistCreateImportPreviewMutation();
  const publishMutation = useChecklistCreateImportPublishMutation();
  const stores = liveStores ?? sheet.stores;

  const included = useMemo(() => groups.filter((g) => !g.excluded), [groups]);
  const toFix = useMemo(() => included.filter((g) => groupProblems(g).length > 0).length, [included]);
  const toCheck = useMemo(() => included.filter((g) => groupChecks(g).length > 0).length, [included]);
  // A wide screen always has one open beside the list; a phone starts with the list, unless there is only one to show.
  const single = groups.length === 1;
  const activeKey = openKey ?? (wide || single ? groups[0]?.key ?? null : null);

  const showGroups = (next: EditableGroup[]) => {
    setGroups(next);
    setOpenKey(wide ? nextToFix(next, null) : null);
    setStep('review');
  };

  const close = () => {
    setStep('upload');
    setSheet(EMPTY_SHEET);
    setGroups([]);
    setOpenKey(null);
    setSchedule(DEFAULT_SCHEDULE);
    setSummary(null);
    previewMutation.reset();
    publishMutation.reset();
    onClose();
  };

  const handleFile = (file: File) =>
    previewMutation.mutate(file, {
      onSuccess: (data) => {
        setSheet({ stores: data.stores, warnings: data.warnings });
        showGroups(toEditableGroups(data));
      },
    });

  const readInitial = useRef<File | null>(null);
  useEffect(() => {
    if (!open || !initialFile || readInitial.current === initialFile) return;
    readInitial.current = initialFile;
    handleFile(initialFile);
    // handleFile is recreated every render; the ref keeps this to one read per file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  const handlePublish = () =>
    publishMutation.mutate(toPublishPayload(included, schedule), {
      onSuccess: (data) => {
        setSummary(data);
        setGroups(failedGroups(included, data));
        setStep('done');
      },
    });

  // Read by setProof, so the actions never change and only what was edited redraws.
  const latestGroups = useRef(groups);
  useEffect(() => { latestGroups.current = groups; }, [groups]);

  const actions = useMemo<ReviewActions>(() => ({
    updateGroup: (key, patch) => setGroups((prev) => prev.map((g) => (g.key === key ? patchGroup(g, patch) : g))),
    includeAll: (on) => setGroups((prev) => prev.map((g) => ({ ...g, excluded: !on }))),
    acceptChecks: (key) => setGroups((prev) => prev.map((g) => (g.key === key ? clearChecks(g) : g))),
    setAnswer: (answer, scope) => setGroups((prev) => setAnswer(prev, answer, scope)),
    setProof: (on, scope) => {
      const changed = countProofChanges(latestGroups.current, on, scope);
      if (changed === 0) {
        toast.info(on ? 'Nothing to change: only Y/N and Pass/Fail take a photo and remark.' : 'No photo and remark to remove here.');
        return;
      }
      setGroups((prev) => setProof(prev, on, scope));
      toast.success(`${on ? 'Added photo + remark to' : 'Removed photo + remark from'} ${plural(changed, 'question')}`);
    },
    setLabel: (key, id, text) => setGroups((prev) => setLabel(prev, key, id, text)),
    setOptions: (key, id, text) => setGroups((prev) => setOptions(prev, key, id, text)),
    setAudit: (key, id, patch) => setGroups((prev) => setAudit(prev, key, id, patch)),
    removeItem: (key, id) => setGroups((prev) => removeItem(prev, key, id)),
  }), []);

  const showNextToFix = () => {
    const next = nextToFix(groups, activeKey);
    setOpenKey(next);
    if (next === activeKey) showInStep(ISSUES_ID);
  };

  const reviewFooter = () => {
    const blocker = batchBlocker(included.length);
    const editing = !wide && !single && activeKey !== null;
    const checkNote = toCheck > 0 ? { tone: 'check' as const, text: `${plural(toCheck, 'checklist')} worth a look, marked in amber` } : null;
    return (
      <StepFooter
        back={editing ? { label: 'All checklists', onClick: () => setOpenKey(null) } : { label: 'Change file', onClick: () => setStep('upload') }}
        next={toFix > 0
          ? { label: `Show what to fix (${toFix})`, onClick: showNextToFix }
          : { label: wide ? `Continue with ${plural(included.length, 'checklist')}` : `Continue (${included.length})`, onClick: () => setStep('schedule'), disabled: blocker !== null }}
        note={toFix === 0 && blocker ? { tone: 'fix', text: blocker } : checkNote}
      />
    );
  };

  const views: Record<SheetStep, () => { body: ReactNode; footer?: ReactNode }> = {
    upload: () => ({
      body: (
        <ImportUploadStep
          pasteId="create-import-paste"
          columns={TEMPLATE_COLUMNS}
          guide={<QuestionTypesGuide />}
          onFile={handleFile}
          downloadTemplate={checklistCreateImportApi.downloadTemplate}
          reading={previewMutation.isPending}
          error={previewMutation.isError ? errorText(previewMutation.error, "We couldn't read that file. Check the columns and try again.") : null}
        />
      ),
      // Coming back to change the file keeps the current one until a new one is read.
      footer: groups.length > 0 && <StepFooter next={{ label: `Keep the current ${plural(groups.length, 'checklist')}`, onClick: () => setStep('review'), disabled: previewMutation.isPending }} />,
    }),
    review: () => ({
      body: (
        <CreateImportReviewStep
          groups={groups}
          warnings={sheet.warnings}
          stores={stores}
          activeKey={activeKey}
          onOpen={setOpenKey}
          wide={wide}
          actions={actions}
        />
      ),
      footer: reviewFooter(),
    }),
    schedule: () => ({
      body: (
        <CreateImportScheduleStep
          groups={included}
          stores={stores}
          schedule={schedule}
          onChange={(patch) => setSchedule((prev) => ({ ...prev, ...patch }))}
          error={publishMutation.isError ? errorText(publishMutation.error, "Couldn't create these checklists. Try again.") : null}
        />
      ),
      footer: (
        <StepFooter
          back={{ label: 'Back', onClick: () => setStep('review'), disabled: publishMutation.isPending }}
          next={{
            label: `Create ${plural(included.length, 'checklist')}`,
            onClick: handlePublish,
            isLoading: publishMutation.isPending,
            disabled: included.some(usesBatchTimes) && timesProblem(schedule) !== null,
          }}
        />
      ),
    }),
    done: () => ({
      body: summary && <CreateImportDoneStep summary={summary} />,
      footer: groups.length > 0
        ? <StepFooter back={{ label: 'Close', onClick: close }} next={{ label: `Fix the ${groups.length} that failed`, onClick: () => showGroups(groups) }} />
        : <StepFooter next={{ label: 'Done', onClick: close }} />,
    }),
  };
  const { body, footer } = views[step]();

  return (
    <SheetImportModal
      open={open}
      onClose={close}
      title="Bulk create checklists"
      description="Make many checklists at once from one sheet."
      step={step}
      hasWork={groups.length > 0 && step !== 'done'}
      saving={publishMutation.isPending}
      footer={footer}
    >
      {body}
    </SheetImportModal>
  );
};
