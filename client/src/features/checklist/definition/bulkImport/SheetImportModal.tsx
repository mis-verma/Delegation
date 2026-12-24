import type { ReactNode } from 'react';
import { useConfirm } from '../../../../components';
import { ImportModal } from '../../../../components/importDialog';
import { SHEET_STEPS, type SheetStep } from './sheetSteps';

const STEP_NAMES = ['Add rows', 'Check', 'Schedule'];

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

/** The frame both checklist imports share, with a question before unsaved rows are lost. */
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
    <ImportModal
      open={open}
      onClose={onClose}
      confirmClose={hasWork || saving ? askBeforeClose : undefined}
      title={title}
      description={description}
      steps={STEP_NAMES}
      step={SHEET_STEPS.indexOf(step)}
      panelClassName="flex min-h-0 flex-1 flex-col"
      footer={footer}
    >
      {children}
    </ImportModal>
  );
};
