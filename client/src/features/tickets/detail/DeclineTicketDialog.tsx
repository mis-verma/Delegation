import { useState } from 'react';
import { Ban, Building2, CheckCheck, Copy, FileQuestion } from 'lucide-react';
import { Button, Modal, ToggleChip } from '../../../components';
import { NOTE_FIELD_CLASS } from '../../../components/textarea';
import { haptic } from '../../../lib/haptics';

const MIN_REASON = 5;
const QUICK_REASONS = [
  { label: 'Not our department', icon: Building2 },
  { label: 'Already done', icon: CheckCheck },
  { label: 'Not enough detail', icon: FileQuestion },
  { label: 'Duplicate ticket', icon: Copy },
];

interface DeclineTicketDialogProps {
  noun?: string;
  open: boolean;
  ticketTitle: string;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export const DeclineTicketDialog = ({ noun = 'ticket', open, ticketTitle, isPending, onCancel, onConfirm }: DeclineTicketDialogProps) => {
  const [reason, setReason] = useState('');
  const quickReasons = QUICK_REASONS.map((r) => (r.label === 'Duplicate ticket' ? { ...r, label: `Duplicate ${noun}` } : r));
  const trimmed = reason.trim();
  const close = () => {
    if (isPending) return;
    setReason('');
    onCancel();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="md"
      closeButtonClassName="sm:hidden"
      icon={<Ban className="size-5" />}
      title={`Decline this ${noun}`}
      description="It closes and goes back to the person who sent it with your reason. It does not count in anyone's score."
      footer={
        <div className="flex w-full items-center justify-end gap-3">
          <Button variant="outline" size="sm" onClick={close} disabled={isPending} className="hidden sm:inline-flex font-display">Cancel</Button>
          <Button variant="danger" size="sm" onClick={() => { haptic('warning'); onConfirm(trimmed); }} isLoading={isPending} disabled={trimmed.length < MIN_REASON} className="max-sm:w-full font-display">
            {`Decline ${noun}`}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="rounded-lg border border-border/60 bg-surface-hover/50 px-3 py-2 t-card font-display font-semibold text-text line-clamp-2 break-words">{ticketTitle}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick reasons">
          {quickReasons.map(({ label, icon: Icon }) => (
            <ToggleChip key={label} tone="danger" on={trimmed === label} onClick={() => setReason(label)}>
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </ToggleChip>
          ))}
        </div>
        <label htmlFor="decline-reason" className="t-label">Why are you declining it?</label>
        <textarea
          id="decline-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="For example: this is for the IT team, please raise it with them."
          className={NOTE_FIELD_CLASS}
        />
        <p className="t-meta text-text-muted">{trimmed.length < MIN_REASON ? `At least ${MIN_REASON} characters.` : `${trimmed.length} of 1000`}</p>
      </div>
    </Modal>
  );
};
