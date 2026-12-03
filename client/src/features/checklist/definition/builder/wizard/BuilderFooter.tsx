import { AlertCircle, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { Button } from '../../../../../components';
import { cn } from '@/lib/utils';
import { useEmbeddedBuilder } from '../embeddedBuilder';

interface Props {
  step: number;
  stepCount: number;
  stepValid: boolean;
  blockReason: string;
  isEditing: boolean;
  isDirty: boolean;
  canSubmit: boolean;
  hasPeople: boolean;
  hasName: boolean;
  savedDraftId?: string;
  isSaving: boolean;
  isSavingDraft: boolean;
  hasError: boolean;
  errorMessage: string;
  isConflict: boolean;
  onBack: () => void;
  onNext: () => void;
  onSaveDraft: () => void;
  onSaveStay: () => void;
  onSubmit: () => void;
  onReloadLatest: () => void;
}

/** Plain status text for the edit state, so it never reads as a button. The editor saves on request, so it says so rather than claiming auto-save. */
const SaveStatus = ({ saving, dirty }: { saving: boolean; dirty: boolean }) => (
  <span role="status" className="inline-flex items-center gap-1.5 px-1 t-meta font-display font-medium text-text-muted">
    <span
      aria-hidden="true"
      className={cn('size-1.5 rounded-full', saving ? 'animate-pulse bg-primary-500' : dirty ? 'bg-warning' : 'bg-success')}
    />
    {saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}
  </span>
);

export const BuilderFooter = ({
  step, stepCount, stepValid, blockReason, isEditing, isDirty, canSubmit, hasPeople, hasName, savedDraftId,
  isSaving, isSavingDraft, hasError, errorMessage, isConflict,
  onBack, onNext, onSaveDraft, onSaveStay, onSubmit, onReloadLatest,
}: Props) => {
  // Inside the dialog the body is the only scroll area, so the bar sits flush at its bottom edge.
  const embedded = useEmbeddedBuilder();
  const saving = isSaving || isSavingDraft;
  const isLast = step === stepCount - 1;
  return (
    <div
      className={cn(
        'sticky z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/60 bg-surface py-3',
        embedded
          ? 'bottom-0 -mx-4 px-4 sm:-mx-5 sm:px-5'
          : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-0 -mx-4 px-4 sm:-mx-8 sm:px-8 rounded-b-2xl',
      )}
    >
      {hasError && (
        <div role="alert" className="order-first flex w-full flex-wrap items-start gap-x-3 gap-y-1.5 t-meta font-display font-medium text-danger">
          <p className="flex min-w-0 flex-1 items-start gap-1.5">
            <AlertCircle size={13} className="shrink-0 mt-0.5" aria-hidden />
            <span className="min-w-0 break-words">{errorMessage}</span>
          </p>
          {isEditing && isConflict && (
            <Button type="button" variant="outline" size="sm" onClick={onReloadLatest} className="font-display pointer-coarse:h-11">
              Load latest version
            </Button>
          )}
        </div>
      )}
      {!isLast && !stepValid && (
        <p role="status" className="order-first flex w-full items-start gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3 py-2 t-meta font-display font-medium text-warning">
          <AlertCircle size={14} className="mt-px shrink-0" aria-hidden />
          <span className="min-w-0">{blockReason}</span>
        </p>
      )}

      {step > 0 ? (
        <Button type="button" variant="secondary" size="sm" onClick={onBack} className="font-display pointer-coarse:h-11">
          <ChevronLeft size={15} />
          <span>Back</span>
        </Button>
      ) : <span />}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isEditing && <SaveStatus saving={saving} dirty={isDirty} />}

        {!isLast && !isEditing && (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onSaveDraft}
            isLoading={isSavingDraft}
            disabled={!hasName}
            title={!hasName ? 'Give it a name first' : 'Save what you have and finish later'}
            className="font-display pointer-coarse:h-11"
          >
            <Save size={15} aria-hidden />
            <span>{savedDraftId ? 'Update draft' : 'Save draft'}</span>
          </Button>
        )}
        {!isLast && isEditing && isDirty && (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onSaveStay}
            isLoading={isSaving}
            disabled={!canSubmit}
            title={canSubmit ? 'Save now and keep editing' : 'Fix the step that needs attention first'}
            className="font-display pointer-coarse:h-11"
          >
            <Save size={15} aria-hidden />
            <span>Save</span>
          </Button>
        )}
        {!isLast && (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onNext}
            aria-disabled={!stepValid}
            className={cn('font-display pointer-coarse:h-11', !stepValid && 'opacity-60')}
          >
            <span>Next</span>
            <ChevronRight size={15} />
          </Button>
        )}

        {isLast && !isEditing && (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onSaveDraft}
            isLoading={isSavingDraft}
            disabled={!hasName}
            className="font-display pointer-coarse:h-11"
          >
            <Save size={15} aria-hidden />
            <span>{savedDraftId ? 'Update draft' : 'Save draft'}</span>
          </Button>
        )}
        {isLast && (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onSubmit}
            isLoading={isSaving}
            disabled={!canSubmit}
            className="font-display pointer-coarse:h-11"
          >
            {isSaving ? 'Saving…' : !hasPeople ? 'Save as draft' : isEditing ? 'Save changes' : 'Create checklist'}
          </Button>
        )}
      </div>
    </div>
  );
};
