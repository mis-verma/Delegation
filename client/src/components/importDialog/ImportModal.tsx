import type { ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSlideFrom } from '../../lib/useSlideFrom';
import { Modal } from '../modal';
import { ImportSteps } from './ImportSteps';

/** One step scrolls as one page. */
export const STEP_SCROLL = 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-5 custom-scrollbar';

const STEPS = ['Add rows', 'Check', 'Done'] as const;

interface ImportModalProps {
  open?: boolean;
  onClose: () => void;
  title: string;
  description: string;
  steps?: readonly string[];
  /** The step on show; the number of steps once all are done. */
  step: number;
  size?: 'xl' | '3xl';
  /** Rows were read and not saved yet, so closing asks first. */
  dirty?: boolean;
  confirmClose?: () => boolean | Promise<boolean>;
  footer?: ReactNode;
  panelClassName?: string;
  children: ReactNode;
}

/** The frame every file import shares: one fixed size, the steps always in view, and each step sliding in from the side it sits on. */
export const ImportModal = ({ open = true, onClose, title, description, steps = STEPS, step, size = '3xl', dirty, confirmClose, footer, panelClassName = STEP_SCROLL, children }: ImportModalProps) => {
  const slideFrom = useSlideFrom(step);
  return (
    <Modal
      hideDescriptionOnPhone
      open={open}
      onClose={onClose}
      dirty={dirty}
      confirmClose={confirmClose}
      title={title}
      description={description}
      icon={<UploadCloud size={18} aria-hidden="true" />}
      size={size}
      contentClassName="h-[90dvh] sm:h-[min(90dvh,48rem)]"
      bodyClassName="gap-0 overflow-hidden p-0 sm:pb-0"
      footerClassName="px-4 sm:px-5"
      footer={footer}
    >
      <div className="shrink-0 px-4 py-3 sm:px-5"><ImportSteps steps={steps} current={step} /></div>
      <div key={step} style={slideFrom} className={cn('tab-slide', panelClassName)}>{children}</div>
    </Modal>
  );
};
