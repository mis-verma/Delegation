import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../../../../components';
import { cn } from '@/lib/utils';
import { useEmbeddedBuilder } from '../embeddedBuilder';

interface Props {
  above?: ReactNode;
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

type SaveState = 'saving' | 'dirty' | 'saved';

const SAVE_STATE: Record<SaveState, { dot: string; label: string }> = {
  saving: { dot: 'animate-pulse bg-primary-500', label: 'Saving…' },
  dirty: { dot: 'bg-warning', label: 'Unsaved changes' },
  saved: { dot: 'bg-success', label: 'Saved' },
};

const SaveStatus = ({ state }: { state: SaveState }) => (
  <span role="status" className="inline-flex items-center gap-1.5 px-1 t-meta font-display font-medium text-text-muted">
    <span aria-hidden="true" className={cn('size-2 rounded-full sm:size-1.5', SAVE_STATE[state].dot)} />
    <span className="max-sm:sr-only">{SAVE_STATE[state].label}</span>
  </span>
);

const submitLabel = ({ saving, hasPeople, isEditing }: { saving: boolean; hasPeople: boolean; isEditing: boolean }) =>
  [saving && 'Saving…', !hasPeople && 'Save as draft', isEditing && 'Save changes', 'Create checklist'].find(Boolean);

const TOUCH = 'font-display pointer-coarse:h-11';

export const BuilderFooter = ({
  above, step, stepCount, stepValid, blockReason, isEditing, isDirty, canSubmit, hasPeople, hasName, savedDraftId,
  isSaving, isSavingDraft, hasError, errorMessage, isConflict,
  onBack, onNext, onSaveDraft, onSaveStay, onSubmit, onReloadLatest,
}: Props) => {
  const embedded = useEmbeddedBuilder();
  const saving = isSaving || isSavingDraft;
  const isLast = step === stepCount - 1;
  const saveState: SaveState = saving ? 'saving' : isDirty ? 'dirty' : 'saved';
  return (
    <div
      className={cn(
        'app-action-bar sticky z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/60 bg-surface py-2.5 sm:py-3',
        embedded
          ? 'bottom-0 -mx-4 px-4 sm:-mx-5 sm:px-5'
          // Clears the bottom nav; while the keyboard is up the nav is hidden, so the bar sits on the screen edge instead of floating over the form.
          : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))] [:root[data-keyboard=open]_&]:bottom-0 md:bottom-0 -mx-4 px-4 sm:-mx-6 sm:px-6 rounded-b-2xl',
      )}
    >
      {above}
      {hasError && (
        <div role="alert" className="order-first flex w-full flex-wrap items-start gap-x-3 gap-y-1.5 t-meta font-display font-medium text-danger">
          <p className="min-w-0 flex-1 break-words">{errorMessage}</p>
          {isEditing && isConflict && (
            <Button type="button" variant="outline" size="sm" onClick={onReloadLatest} className={TOUCH}>
              Load latest version
            </Button>
          )}
        </div>
      )}
      {!isLast && !stepValid && (
        <p role="status" className="order-first w-full t-meta font-display font-semibold text-warning sm:text-right">{blockReason}</p>
      )}

      {step > 0 ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onBack}
          className={cn(TOUCH, embedded && 'max-sm:px-3')}
        >
          <ChevronLeft size={16} />
          <span className={cn(embedded && 'max-sm:sr-only')}>Back</span>
        </Button>
      ) : <span />}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isEditing && <SaveStatus state={saveState} />}

        {!isLast && !isEditing && (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onSaveDraft}
            isLoading={isSavingDraft}
            disabled={!hasName}
            title={!hasName ? 'Give it a name first' : 'Save what you have and finish later'}
            className={TOUCH}
          >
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
            className={TOUCH}
          >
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
            className={cn(TOUCH, 'border-sky-brand bg-sky-brand text-sky-brand-ink hover:bg-sky-brand/90 focus-visible:ring-sky-brand/40', !stepValid && 'opacity-60')}
          >
            <span>Next</span>
            <ChevronRight size={16} />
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
            className={TOUCH}
          >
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
            className={TOUCH}
          >
            {submitLabel({ saving: isSaving, hasPeople, isEditing })}
          </Button>
        )}
      </div>
    </div>
  );
};
