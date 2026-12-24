import { useId, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Modal, Textarea } from '../../../components';

const REASON_MIN = 3;

interface DeleteReasonDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  placeholder: string;
  isDeleting: boolean;
  onDelete: (reason: string) => void;
  onClose: () => void;
}

/** Asks why before runs are deleted for good. The reason goes to the audit log. */
export const DeleteReasonDialog = ({ title, description, confirmLabel, placeholder, isDeleting, onDelete, onClose }: DeleteReasonDialogProps) => {
  const reasonId = useId();
  const [text, setText] = useState('');
  const reason = text.trim();
  return (
    <Modal
      open
      onClose={() => { if (!isDeleting) onClose(); }}
      title={title}
      description={description}
      icon={<Trash2 aria-hidden />}
      iconTone="danger"
      dirty={reason.length > 0}
      bodyClassName="flex flex-col gap-4"
      footer={(
        <>
          <Button type="button" variant="outline" size="sm" disabled={isDeleting} onClick={onClose}>Keep</Button>
          <Button type="button" variant="danger" size="sm" disabled={reason.length < REASON_MIN} isLoading={isDeleting} onClick={() => onDelete(reason)}>
            {!isDeleting && <Trash2 aria-hidden />}
            {confirmLabel}
          </Button>
        </>
      )}
    >
      <Textarea
        id={reasonId}
        label="Why?"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder={placeholder}
        className="min-h-0 resize-none"
      />
    </Modal>
  );
};
