import type { ReactNode } from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, PANEL_CLASS } from '../../../../components';
import { ChecklistHeadline } from '../ChecklistHeadline';
import { AutoSubmitNote, ChecklistSubmitButton, ChecklistSubmitError } from '../ChecklistSubmitBar';
import { PhotosMissingBadge } from './FillBottomBar';
import type { SubmitRun } from './useSubmitRun';
import type { FillProgress } from './fillProgress';

interface FillAsideProps {
  progress: FillProgress;
  completion: number;
  isComplete: boolean;
  compliance: number | null;
  late?: ReactNode;
  canSubmit: boolean;
  resubmit: boolean;
  submit: SubmitRun;
  onNext?: () => void;
  onGoToPhoto?: (id: string) => void;
  title: string;
  selfCompleteAll?: ReactNode;
  autoSubmitAt?: number | null;
}

export const FillAside = ({
  progress, completion, isComplete, compliance, late, canSubmit, resubmit, submit, onNext, onGoToPhoto, title, selfCompleteAll, autoSubmitAt = null,
}: FillAsideProps) => (
  <aside aria-label={title} className="hidden lg:col-span-4 lg:flex lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100dvh_-_2rem)] flex-col gap-3 overflow-hidden">
    <div className={cn(PANEL_CLASS, 'flex shrink-0 flex-col gap-4 p-4')}>
      <ChecklistHeadline done={progress.done} total={progress.total} progress={completion} overdue={progress.overdue} isComplete={isComplete} compliance={compliance} />
      {late}
      <PhotosMissingBadge missing={progress.photosMissing} onGoTo={onGoToPhoto} className="w-full justify-center" />
      <ChecklistSubmitError submit={submit} />
      {canSubmit ? (
        <ChecklistSubmitButton submit={submit} resubmit={resubmit} className="w-full" />
      ) : progress.left > 0 && onNext ? (
        <Button variant="outline" size="md" className="h-11 w-full font-display" onClick={onNext}>
          Next question
          <ArrowDown size={16} aria-hidden />
        </Button>
      ) : null}
      {canSubmit && <AutoSubmitNote at={autoSubmitAt} className="justify-center" />}
      {selfCompleteAll}
    </div>
  </aside>
);
