import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { Modal } from '../modal';
import { Button } from '../button';
import { NOTE_FIELD_CLASS } from '../textarea';
import { cn } from '@/lib/utils';

const MAX_REMARK = 1000;
const COUNTER_FROM = 800;

interface StatusRemarkDialogProps {
  itemTitle: string;
  from: ReactNode;
  to: ReactNode;
  confirmLabel: string;
  description: string;
  placeholder?: string;
  onCancel: () => void;
  onConfirm: (remark: string) => void;
  isSubmitting?: boolean;
  nested?: boolean;
  history?: ReactNode;
  attachments?: ReactNode;
  suggestions?: string[];
  optional?: boolean;
  confirmWithNoteLabel?: string;
  title?: string;
}

export const StatusRemarkDialog = ({
  itemTitle, from, to, confirmLabel, description, placeholder,
  onCancel, onConfirm, isSubmitting = false, nested = false, history, attachments, suggestions,
  optional = false, confirmWithNoteLabel, title,
}: StatusRemarkDialogProps) => {
  const isTouch = useMediaQuery('(pointer: coarse)');
  const [remark, setRemark] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [attempted, setAttempted] = useState(false);

  const trimmed = remark.trim();
  const isEmpty = trimmed.length === 0;
  const picked = suggestions?.find((s) => s === trimmed);

  const showError = !optional && attempted && isEmpty;

  // A suggestion swaps another suggestion, but is added after anything the person typed.
  const applySuggestion = (s: string) => {
    setRemark(isEmpty || picked ? s : `${trimmed.replace(/[.\s]+$/, '')}. ${s}`);
    if (!isTouch) textareaRef.current?.focus();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (isSubmitting) return;
    if (isEmpty && !optional) {
      textareaRef.current?.focus();
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <Modal
      open
      onClose={onCancel}
      modal={!nested}
      dirty={!isEmpty}
      size="md"
      title={title ?? (optional ? 'Add a note?' : 'Add a remark')}
      description={description}
      footer={
        <div className="flex w-full justify-end gap-3">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} className="hidden sm:inline-flex">
            Cancel
          </Button>
          <Button
            type="submit"
            form="status-remark-form"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            className="max-sm:w-full"
          >
            {optional && !isEmpty ? (confirmWithNoteLabel ?? confirmLabel) : confirmLabel}
          </Button>
        </div>
      }
    >
      <form id="status-remark-form" onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <div className="flex flex-col gap-1.5">
          <p className="truncate t-meta text-text-muted" title={itemTitle}>{itemTitle}</p>
          <div role="group" aria-label="Status change" className="flex flex-wrap items-center gap-1.5">
            {from}
            <ArrowRight size={16} strokeWidth={2.25} className="shrink-0 text-text-light" aria-label="to" />
            {to}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="status-remark" className="t-label">{optional ? 'Remark (optional)' : 'Remark'}</label>

          {suggestions && suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => applySuggestion(s)}
                  aria-pressed={picked === s}
                  className={`inline-flex items-center gap-1.5 h-8 pointer-coarse:h-11 px-3 rounded-full border t-meta transition-colors duration-150 ease-out cursor-pointer [-webkit-tap-highlight-color:transparent] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 ${
                    picked === s
                      ? 'border-primary-500/40 bg-primary-500/10 text-primary-700 dark:text-primary-300 font-semibold'
                      : 'border-border/60 bg-surface text-text-secondary font-medium hover:border-border-hover active:bg-surface-hover'
                  }`}
                >
                  {picked === s && <Check size={14} strokeWidth={2.75} aria-hidden="true" />}
                  {s}
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            id="status-remark"
            autoFocus={!isTouch}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            rows={2}
            maxLength={MAX_REMARK}
            aria-invalid={showError}
            aria-describedby={showError ? 'status-remark-error' : undefined}
            placeholder={placeholder ?? 'Say what changed'}
            className={cn(NOTE_FIELD_CLASS, 'max-h-40 field-sizing-content', showError && 'border-danger focus:border-danger')}
          />
          {(showError || remark.length >= COUNTER_FROM) && (
            <div className="flex items-start justify-between gap-3">
              {showError && <p id="status-remark-error" role="alert" className="t-meta font-semibold text-danger">Add a short remark first.</p>}
              {remark.length >= COUNTER_FROM && (
                <span className="ml-auto shrink-0 t-meta font-semibold text-text-muted tabular-nums">{remark.length}/{MAX_REMARK}</span>
              )}
            </div>
          )}
        </div>

        {attachments}
      </form>

      {history && (
        <div className="border-t border-border/50 pt-3">{history}</div>
      )}
    </Modal>
  );
};
