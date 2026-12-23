import type { ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';
import { Button, Modal, useConfirm } from '../../../../components';
import { ImportIssue, ImportSteps } from '../../../../components/importDialog';
import { SHEET_STEPS, type SheetStep } from './sheetSteps';

const STEP_NAMES = ['Add rows', 'Check', 'Schedule'];

interface FooterAction { label: string; onClick: () => void; disabled?: boolean; isLoading?: boolean }

interface SheetFooterProps {
  back?: FooterAction;
  next: FooterAction;
  note?: { tone: 'check' | 'fix'; text: string } | null;
}

/** Back on the left, the one next action on the right, and above them what stands in the way. */
export const SheetFooter = ({ back, next, note }: SheetFooterProps) => (
  <div className="flex w-full flex-col gap-2">
    {note && <div className="flex sm:justify-end" role="status"><ImportIssue tone={note.tone}>{note.text}</ImportIssue></div>}
    <div className="flex items-center gap-2 sm:justify-between">
      {back && <Button variant="outline" onClick={back.onClick} disabled={back.disabled} className="shrink-0 max-sm:h-11">{back.label}</Button>}
      <Button onClick={next.onClick} disabled={next.disabled} isLoading={next.isLoading} className="max-sm:h-11 max-sm:min-w-0 max-sm:flex-1 sm:ml-auto">{next.label}</Button>
    </div>
  </div>
);

interface SheetImportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  step: SheetStep;
  /** Rows were read and not saved yet, so closing asks first. */
  hasWork: boolean;
  saving: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

/** The frame both sheet imports share: one fixed size, the step bar, and a question before unsaved rows are lost. */
export const SheetImportModal = ({ open, onClose, title, description, step, hasWork, saving, footer, children }: SheetImportModalProps) => {
  const confirm = useConfirm();
  const askBeforeClose = () => !saving && confirm({
    title: 'Close this import?',
    description: 'What you checked here will be lost, and you will need to add the rows again.',
    confirmLabel: 'Close',
    cancelLabel: 'Keep working',
    variant: 'danger',
  });

  return (
    <Modal hideDescriptionOnPhone
      open={open}
      onClose={onClose}
      confirmClose={hasWork || saving ? askBeforeClose : undefined}
      title={title}
      description={description}
      icon={<UploadCloud size={18} aria-hidden="true" />}
      size="3xl"
      contentClassName="h-[90dvh] sm:h-[min(90dvh,52rem)]"
      bodyClassName="gap-0 overflow-hidden p-0 sm:pb-0"
      footerClassName="px-4 sm:px-5"
      footer={footer}
    >
      <div className="shrink-0 px-4 py-3 sm:px-5"><ImportSteps steps={STEP_NAMES} current={SHEET_STEPS.indexOf(step)} /></div>
      <div key={step} className="flex min-h-0 flex-1 flex-col duration-200 animate-in fade-in slide-in-from-bottom-1">{children}</div>
    </Modal>
  );
};
