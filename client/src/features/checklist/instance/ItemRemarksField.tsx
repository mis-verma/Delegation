import { memo, useCallback, useState } from 'react';
import { MessageSquare, MessageSquareWarning, Ban, Pencil, X } from 'lucide-react';
import { useSetChecklistInstanceItemDoneMutation } from '../hook';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '../../../components/ui/dialog';
import { Button, Textarea } from '../../../components';
import { useConfirm } from '@/components/confirmDialog';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { hasInlineNa } from './fill/inlineNa';
import { useReviewEdits } from './reviewEdits';
import { useMarkNotApplicable } from './useMarkNotApplicable';
import { cn } from '@/lib/utils';

interface ItemRemarksFieldProps {
  item: ChecklistInstanceItem;
  instanceId: string;
  required: boolean;
  canEdit: boolean;
}

export type RemarkMode = 'remark' | 'na' | 'no';
type Mode = RemarkMode;

const COPY: Record<Mode, { title: string; hint: string; placeholder: string; save: string }> = {
  remark: {
    title: 'Remark',
    hint: 'A note for whoever reviews this checklist.',
    placeholder: 'e.g. Shelf 3 restocked from the back store',
    save: 'Save remark',
  },
  no: {
    title: 'Why is it No?',
    hint: 'Say why the answer is No. The reviewer sees your reason.',
    placeholder: 'e.g. The shelf was empty when I checked',
    save: 'Save answer',
  },
  na: {
    title: 'Mark as not applicable',
    hint: "Say why this step doesn't apply today. It counts as done, and the reviewer sees your reason.",
    placeholder: 'e.g. No cash deliveries on Sundays',
    save: 'Mark not applicable',
  },
};

const AUDIT_NA_COPY = {
  hint: "Say why there's nobody to check today. The whole audit counts as done, and the reviewer sees your reason.",
  placeholder: 'e.g. Store was closed today',
};

interface RemarkDialogProps {
  item: ChecklistInstanceItem;
  instanceId: string;
  mode: Mode;
  saved: string;
  missing: boolean;
  onClose: () => void;
}

export const RemarkDialog = ({ item, instanceId, mode, saved, missing, onClose }: RemarkDialogProps) => {
  const [value, setValue] = useState(saved);
  const mutation = useSetChecklistInstanceItemDoneMutation(instanceId);
  const { record } = useReviewEdits();
  const confirm = useConfirm();
  const dirty = value.trim() !== saved;

  const handleOpenChange = async (next: boolean) => {
    if (next) return;
    if (dirty) {
      const ok = await confirm({
        title: 'Discard this?',
        description: "What you've typed hasn't been saved.",
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        variant: 'danger',
      });
      if (!ok) return;
    }
    onClose();
  };

  const save = () => {
    const text = value.trim();
    if (mode === 'na') {
      record(item);
      mutation.mutate(
        { itemId: item.id, isDone: true, notApplicable: true, remarks: text || undefined },
        { onSuccess: onClose },
      );
      return;
    }
    if (mode === 'no') {
      record(item);
      mutation.mutate(
        { itemId: item.id, isDone: true, booleanAnswer: 'NO', remarks: text },
        { onSuccess: onClose },
      );
      return;
    }
    mutation.mutate(
      { itemId: item.id, isDone: item.isDone, remarks: text || null },
      { onSuccess: onClose },
    );
  };

  const baseCopy = COPY[mode];
  const failWording = item.itemType === 'PASS_FAIL' && mode === 'no'
    ? { ...baseCopy, title: 'Why did it fail?', hint: 'Say why it failed. The reviewer sees your reason.' }
    : baseCopy;
  const copy = mode === 'na' && item.itemType === 'AUDIT' ? { ...baseCopy, ...AUDIT_NA_COPY } : failWording;
  const reasonOptional = mode === 'na' && item.naCommentRequired === false;
  const saveDisabled = mode === 'na' || mode === 'no' ? !value.trim() && !reasonOptional : value.trim() === saved;
  const removing = mode === 'remark' && !!saved && !value.trim();

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="items-start text-left">
          <span
            className={`flex size-11 items-center justify-center rounded-2xl ${mode === 'no' ? 'bg-danger text-white' : mode === 'na' ? 'bg-surface-hover text-text-secondary' : 'bg-primary-600 text-white'}`}
            aria-hidden="true"
          >
            {mode === 'no' ? <X size={20} strokeWidth={3} /> : mode === 'na' ? <Ban size={20} strokeWidth={2.5} /> : <MessageSquare size={18} strokeWidth={2.5} />}
          </span>
          <DialogTitle className="text-lg">{copy.title}</DialogTitle>
          <DialogDescription className="t-card font-medium text-text-secondary">{item.label}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <Textarea
            id={`item-note-${item.id}`}
            label={mode === 'remark' && missing ? "This item is overdue. Say why it isn't done yet." : reasonOptional ? `Optional. ${copy.hint}` : copy.hint}
            labelClassName="font-medium"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={copy.placeholder}
            className="min-h-0 px-3 py-2 rounded-lg resize-none"
          />
          {removing && <span className="t-meta text-text-light">Saving an empty box removes the remark.</span>}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="pointer-coarse:h-12">Cancel</Button>
          </DialogClose>
          <Button type="button" variant={mode === 'no' ? 'danger' : 'primary'} onClick={save} disabled={saveDisabled} isLoading={mutation.isPending} className="pointer-coarse:h-12">
            {removing ? 'Remove remark' : copy.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const RemarkAddControl = ({ item, instanceId, required, canEdit, className }: ItemRemarksFieldProps & { className?: string }) => {
  const [mode, setMode] = useState<Mode | null>(null);
  const closeDialog = useCallback(() => setMode(null), []);
  const saved = item.remarks?.trim() ?? '';
  const missing = required && !item.isDone && !saved;
  if (!canEdit || saved) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setMode('remark')}
        aria-label={missing ? 'Add reason (overdue)' : 'Add remark'}
        title={missing ? 'Add reason (overdue)' : 'Add remark'}
        className={cn(
          'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:size-8 pointer-coarse:size-11 [-webkit-tap-highlight-color:transparent]',
          missing
            ? 'border-danger/25 bg-danger/10 text-danger hover:bg-danger/15'
            : 'border-transparent bg-surface-hover/70 text-text-muted hover:bg-surface-hover hover:text-text',
          className,
        )}
      >
        {missing ? <MessageSquareWarning size={16} aria-hidden /> : <MessageSquare size={16} aria-hidden />}
      </button>
      {mode !== null && (
        <RemarkDialog item={item} instanceId={instanceId} mode={mode} saved={saved} missing={missing} onClose={closeDialog} />
      )}
    </>
  );
};

export const ItemRemarksField = memo(function ItemRemarksField({ item, instanceId, required, canEdit, addInline = false }: ItemRemarksFieldProps & { addInline?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const closeDialog = useCallback(() => setMode(null), []);
  const na = useMarkNotApplicable(item, instanceId);

  const saved = item.remarks?.trim() ?? '';
  const auditStarted = item.itemType === 'AUDIT' && item.submissions.some((s) => s.isDone);
  const canMarkNa = canEdit && !item.isDone && !auditStarted && !hasInlineNa(item) && item.allowNotApplicable !== false;
  const showAddHere = canEdit && !saved && !addInline;
  const showRow = showAddHere || canMarkNa;

  if (item.isNotApplicable) return null;
  if (!canEdit && !saved) return null;
  if (!saved && !showRow && mode === null) return null;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        {saved && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-surface-hover/60 border border-border/50">
            <MessageSquare size={14} className="text-text-light shrink-0 mt-0.5" />
            <p className="flex-1 min-w-0 t-meta text-text-secondary leading-relaxed whitespace-pre-wrap break-words">{saved}</p>
            {canEdit && (
              <button
                type="button"
                onClick={() => setMode('remark')}
                aria-label="Edit remark"
                title="Edit remark"
                className="relative flex items-center justify-center size-7 shrink-0 rounded-md text-text-light hover:text-text hover:bg-surface-hover transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 after:absolute after:-inset-2 sm:after:inset-0 after:content-['']"
              >
                <Pencil size={14} />
              </button>
            )}
          </div>
        )}

        {showRow && (
          <div className="flex flex-wrap items-center gap-1.5">
            {showAddHere && <RemarkAddControl item={item} instanceId={instanceId} required={required} canEdit={canEdit} />}
            {canMarkNa && (
              <button
                type="button"
                onClick={() => (na.needsReason ? setMode('na') : na.markNow())}
                disabled={na.pending}
                className="inline-flex items-center gap-1.5 disabled:opacity-50 min-h-11 sm:min-h-8 pointer-coarse:min-h-11 px-3 rounded-full border border-border-hover t-meta font-display font-semibold text-text-muted hover:text-text hover:border-text-light transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]"
              >
                <Ban size={14} />
                Not applicable
              </button>
            )}
          </div>
        )}
      </div>

      {mode !== null && (
        <RemarkDialog
          item={item}
          instanceId={instanceId}
          mode={mode}
          saved={saved}
          missing={required && !item.isDone && !saved}
          onClose={closeDialog}
        />
      )}
    </>
  );
});
