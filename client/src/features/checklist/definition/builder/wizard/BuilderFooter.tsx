import type { ReactNode } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../../../../components';
import { cn } from '@/lib/utils';
import { useEmbeddedBuilder } from '../embeddedBuilder';

interface Props {
  above?: ReactNode;
  step: number;
  stepCount: number;
  stepValid: boolean;
  /** Next was pressed while something was missing, so the reason turns red. */
  triedNext: boolean;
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
  dirty: { dot: 'bg-late', label: 'Not saved yet' },
  saved: { dot: 'bg-success', label: 'Saved' },
};

// While there are changes, the Save button beside it says the same thing, so phones leave the words out.
const SaveStatus = ({ state }: { state: SaveState }) => (
  <span role="status" className={cn('inline-flex items-center gap-1.5 px-1 t-meta text-text-muted', state === 'dirty' && 'max-sm:sr-only')}>
    <span aria-hidden="true" className={cn('size-2 rounded-full', SAVE_STATE[state].dot)} />
    {SAVE_STATE[state].label}
  </span>
);

const submitLabel = ({ hasPeople, isEditing }: { hasPeople: boolean; isEditing: boolean }) =>
  [!hasPeople && 'Save as draft', isEditing && 'Save changes', 'Create checklist'].find(Boolean);

const TOUCH = 'pointer-coarse:h-11';

export const BuilderFooter = ({
  above, step, stepCount, stepValid, triedNext, blockReason, isEditing, isDirty, canSubmit, hasPeople, hasName, savedDraftId,
  isSaving, isSavingDraft, hasError, errorMessage, isConflict,
  onBack, onNext, onSaveDraft, onSaveStay, onSubmit, onReloadLatest,
}: Props) => {
  const embedded = useEmbeddedBuilder();
  const isLast = step === stepCount - 1;
  const saveState: SaveState = isSaving || isSavingDraft ? 'saving' : isDirty ? 'dirty' : 'saved';
  return (
    <div
      className={cn(
        'app-action-bar flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/60 bg-surface px-4 py-3',
        embedded
          ? 'shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5'
          // Clears the bottom nav; while the keyboard is up the nav is hidden, so the bar sits on the screen edge instead of floating over the form.
          : 'sticky z-20 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] rounded-b-2xl [:root[data-keyboard=open]_&]:bottom-0 md:bottom-0',
      )}
    >
      {above}
      {hasError && (
        <div role="alert" className="order-first flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-sm font-medium text-danger">
          <p className="flex min-w-0 flex-1 basis-56 items-start gap-1.5 break-words">
            <span className="flex h-lh shrink-0 items-center"><AlertCircle size={16} aria-hidden="true" /></span>
            {errorMessage}
          </p>
          {isEditing && isConflict && (
            <Button type="button" variant="outline" size="sm" onClick={onReloadLatest} className={TOUCH}>Load latest version</Button>
          )}
        </div>
      )}
      {!isLast && !stepValid && blockReason && (
        <p role="status" className={cn('order-first flex w-full items-start gap-1.5 text-sm font-medium sm:justify-end', triedNext ? 'text-danger' : 'text-text-muted')}>
          {triedNext && <span className="flex h-lh shrink-0 items-center"><AlertCircle size={16} aria-hidden="true" /></span>}
          {blockReason}
        </p>
      )}

      {step > 0 ? (
        <Button type="button" variant="outline" size="md" onClick={onBack} className={TOUCH}>
          <ChevronLeft size={16} aria-hidden="true" />
          Back
        </Button>
      ) : null}

      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        {isEditing && <span className={cn(isLast && 'max-[22.5rem]:hidden')}><SaveStatus state={saveState} /></span>}
        {!isEditing && (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onSaveDraft}
            isLoading={isSavingDraft}
            disabled={!hasName}
            title={hasName ? 'Save what you have and finish later' : 'Give it a name first'}
            className={TOUCH}
          >
            {savedDraftId ? 'Update draft' : 'Save draft'}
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
            title={canSubmit ? 'Save now and keep editing' : 'Fix the step marked in red first'}
            className={TOUCH}
          >
            Save
          </Button>
        )}
        {isLast ? (
          <Button type="button" size="md" onClick={onSubmit} isLoading={isSaving} disabled={!canSubmit} className={TOUCH}>
            {submitLabel({ hasPeople, isEditing })}
          </Button>
        ) : (
          <Button type="button" size="md" onClick={onNext} aria-disabled={!stepValid} className={cn(TOUCH, !stepValid && 'opacity-60')}>
            Next
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
};
