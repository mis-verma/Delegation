import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { Modal, Button, useConfirm } from '../../../../components';
import { notifyError } from '../../../../lib/queryHelpers';
import { useStoresQuery } from '../../../tickets/hook';
import { useChecklistCreateImportPreviewMutation, useChecklistCreateImportPublishMutation } from '../../hook';
import { checklistCreateImportApi } from '../../../../api/checklistCreateImport';
import type { AnswerMode, CreateImportSummary } from '../../../../api/checklistCreateImport';
import { CreateImportUploadStep } from './CreateImportUploadStep';
import { CreateImportReviewStep, type ReviewActions } from './CreateImportReviewStep';
import { CreateImportDoneStep, CreateImportScheduleStep } from './CreateImportFinishSteps';
import {
  DEFAULT_SCHEDULE, countProofChanges, groupProblem, plural, removeItem, setAnswer, setOptions, setProof, timesProblem, toEditable, toPublishPayload, toggleIds, usesBatchTimes,
  type AnswerScope, type EditableGroup, type ImportStep, type ScheduleState,
} from './createImportModel';

interface ChecklistCreateImportModalProps {
  open: boolean;
  onClose: () => void;
  // A file already picked elsewhere (the assign screen); it is read as soon as the modal opens.
  initialFile?: File | null;
}

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

export const ChecklistCreateImportModal = ({ open, onClose, initialFile }: ChecklistCreateImportModalProps) => {
  const [step, setStep] = useState<ImportStep>('upload');
  const [groups, setGroups] = useState<EditableGroup[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [rowCount, setRowCount] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [storeOptions, setStoreOptions] = useState<{ id: string; name: string }[]>([]);
  const [schedule, setSchedule] = useState<ScheduleState>(DEFAULT_SCHEDULE);
  const [summary, setSummary] = useState<CreateImportSummary | null>(null);
  const [downloading, setDownloading] = useState(false);
  const confirm = useConfirm();

  const { data: liveStores } = useStoresQuery();
  const previewMutation = useChecklistCreateImportPreviewMutation();
  const publishMutation = useChecklistCreateImportPublishMutation();

  const includedGroups = useMemo(() => groups.filter((g) => !g.excluded), [groups]);
  const problemCount = useMemo(() => includedGroups.filter((g) => groupProblem(g)).length, [includedGroups]);
  const blocker = includedGroups.length === 0
    ? 'Include at least one checklist.'
    : problemCount > 0 ? `Fix ${plural(problemCount, 'checklist')} to continue.` : null;

  const handleTemplate = async () => {
    setDownloading(true);
    try {
      await checklistCreateImportApi.downloadTemplate();
    } catch (err) {
      notifyError(err, "Couldn't download the template. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  const reset = () => {
    setStep('upload');
    setGroups([]);
    setSelected(new Set());
    setRowCount(0);
    setWarnings([]);
    setSchedule(DEFAULT_SCHEDULE);
    setSummary(null);
    previewMutation.reset();
    publishMutation.reset();
  };

  const handleClose = async () => {
    if (publishMutation.isPending) return;
    const hasWork = step === 'review' || step === 'schedule';
    const leave = !hasWork || await confirm({
      title: 'Close this import?',
      description: 'The checklists you matched will be lost and you will need to upload the file again.',
      confirmLabel: 'Close',
      cancelLabel: 'Keep working',
      variant: 'danger',
    });
    if (!leave) return;
    reset();
    onClose();
  };

  const handleFile = (file: File) =>
    previewMutation.mutate(file, {
      onSuccess: (data) => {
        setStoreOptions(data.stores);
        setRowCount(data.rows.length);
        setGroups(data.groups.map(toEditable));
        setSelected(new Set());
        setWarnings(data.warnings);
        setStep('review');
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
    publishMutation.mutate(toPublishPayload(includedGroups, schedule), {
      onSuccess: (data) => { setSummary(data); setStep('done'); },
    });

  // Read by setProof, so the actions never change and only the card being edited redraws.
  const latestGroups = useRef(groups);
  useEffect(() => { latestGroups.current = groups; }, [groups]);

  const actions = useMemo<ReviewActions>(() => ({
    updateGroup: (key, patch) => setGroups((prev) => prev.map((g) => (g.key === key ? { ...g, ...patch } : g))),
    setAnswer: (answer: AnswerMode, scope: AnswerScope) => setGroups((prev) => setAnswer(prev, answer, scope)),
    setProof: (on, scope) => {
      const changed = countProofChanges(latestGroups.current, on, scope);
      if (changed === 0) {
        toast.info(on ? 'Nothing to change: only Y/N and Pass/Fail take a photo and remark.' : 'No photo and remark to remove here.');
        return;
      }
      setGroups((prev) => setProof(prev, on, scope));
      toast.success(`${on ? 'Added photo + remark to' : 'Removed photo + remark from'} ${plural(changed, 'question')}`);
    },
    setOptions: (key, id, text) => setGroups((prev) => setOptions(prev, key, id, text)),
    removeItem: (key, id) => {
      setGroups((prev) => removeItem(prev, key, id));
      setSelected((prev) => toggleIds(prev, [id], false));
    },
    toggle: (ids, on) => setSelected((prev) => toggleIds(prev, ids, on)),
  }), []);

  const count = includedGroups.length;
  const batchTimesInvalid = includedGroups.some(usesBatchTimes) && timesProblem(schedule) !== null;

  const views: Record<ImportStep, { body: ReactNode; footer?: ReactNode }> = {
    upload: {
      body: (
        <CreateImportUploadStep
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
        <CreateImportReviewStep
          groups={groups}
          rowCount={rowCount}
          warnings={warnings}
          selected={selected}
          stores={liveStores ?? storeOptions}
          actions={actions}
        />
      ),
      footer: (
        <div className="flex w-full flex-col gap-2">
          {blocker && <p className="t-meta font-semibold text-warning sm:text-right">{blocker}</p>}
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" className="h-10 pointer-coarse:h-11" onClick={() => setStep('upload')}>Start over</Button>
            <Button className="h-10 pointer-coarse:h-11" onClick={() => setStep('schedule')} disabled={blocker !== null}>
              <span className="sm:hidden">Continue ({count})</span>
              <span className="hidden sm:inline">Continue with {plural(count, 'checklist')}</span>
            </Button>
          </div>
        </div>
      ),
    },
    schedule: {
      body: (
        <CreateImportScheduleStep
          groups={includedGroups}
          schedule={schedule}
          onChange={(patch) => setSchedule((prev) => ({ ...prev, ...patch }))}
          error={publishMutation.isError ? errorText(publishMutation.error, "Couldn't create these checklists. Try again.") : null}
        />
      ),
      footer: (
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="outline" className="h-10 pointer-coarse:h-11" onClick={() => setStep('review')}>Back</Button>
          <Button className="h-10 pointer-coarse:h-11" onClick={handlePublish} isLoading={publishMutation.isPending} disabled={batchTimesInvalid}>
            Create {plural(count, 'checklist')}
          </Button>
        </div>
      ),
    },
    done: {
      body: summary && <CreateImportDoneStep summary={summary} />,
      footer: <Button onClick={() => void handleClose()}>Close</Button>,
    },
  };

  return (
    <Modal hideDescriptionOnPhone
      open={open}
      onClose={handleClose}
      title="Bulk create checklists"
      description="Make many checklists at once from one sheet."
      icon={<UploadCloud size={18} className="text-primary-600" />}
      size="3xl"
      footer={views[step].footer}
    >
      {views[step].body}
    </Modal>
  );
};
