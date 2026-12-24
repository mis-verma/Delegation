import { useState, type FormEvent } from 'react';
import { Tag as TagIcon, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, LabelDisc, Modal } from '../../../components';
import { labelColorKey, suggestedLabelColor } from '../../../lib/labelColors';
import { suggestedLabelIcon } from '../../../lib/labelIcons';
import { findLabelClash } from '../../../lib/labelKey';
import { LabelStylePicker } from '../../tags/LabelStylePicker';
import { useCreateTagMutation, useUpdateTagMutation } from '../../tags/hook';
import { FormField } from '../users/FormField';
import type { TagUsage } from '../../../api/tags';
import { usageText } from './labelUsage';

const NAME_MAX = 40;

interface LabelFormModalProps {
  /** The label being changed; without one the form makes a new label. */
  tag?: TagUsage;
  tags: TagUsage[];
  /** Given only for a label that may be deleted. */
  onDelete?: () => void;
  onClose: () => void;
}

export const LabelFormModal = ({ tag, tags, onDelete, onClose }: LabelFormModalProps) => {
  const createTag = useCreateTagMutation();
  const updateTag = useUpdateTagMutation();
  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState<string | null>(tag ? labelColorKey(tag) : null);
  const [icon, setIcon] = useState<string | null>(tag ? (tag.icon ?? 'tag') : null);
  const [touched, setTouched] = useState(false);

  const trimmed = name.trim();
  const look = {
    name: trimmed || 'New label',
    color: color ?? suggestedLabelColor(trimmed || 'label').key,
    icon: icon ?? suggestedLabelIcon(trimmed),
  };
  // Two old spellings can still be recoloured one by one; only a new name has to be free.
  const clash = trimmed !== tag?.name ? findLabelClash(tags.filter((other) => other.id !== tag?.id), trimmed) : undefined;
  const error = clash ? `"${clash.name}" already exists.` : touched && !trimmed ? 'Give the label a name.' : undefined;
  const busy = createTag.isPending || updateTag.isPending;
  const dirty = tag
    ? trimmed !== tag.name || look.color !== labelColorKey(tag) || look.icon !== (tag.icon ?? 'tag')
    : trimmed.length > 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!trimmed || clash || busy) return;
    if (tag && !dirty) {
      onClose();
      return;
    }
    const payload = { name: trimmed, color: look.color, icon: look.icon };
    const onSuccess = () => {
      toast.success(tag ? 'Label saved' : 'Label added');
      onClose();
    };
    if (tag) updateTag.mutate({ id: tag.id, payload }, { onSuccess });
    else createTag.mutate(payload, { onSuccess });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      icon={<TagIcon className="size-5" />}
      title={tag ? 'Edit label' : 'New label'}
      dirty={dirty && !busy}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          {onDelete && (
            <Button type="button" variant="ghost" size="sm" onClick={onDelete} disabled={busy} className="mr-auto font-display text-danger hover:bg-danger/10 max-sm:h-11">
              <Trash2 aria-hidden />
              Delete
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={busy} className="font-display max-sm:hidden">Cancel</Button>
          <Button type="submit" form="label-form" variant="primary" size="sm" isLoading={busy} className="font-display max-sm:h-11 max-sm:flex-1">
            {tag ? 'Save' : 'Add label'}
          </Button>
        </div>
      }
    >
      <form id="label-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div aria-hidden className="flex items-center gap-3 rounded-2xl bg-surface-hover/60 p-3">
          <LabelDisc tag={look} className="size-11" />
          <span className="flex min-w-0 flex-col">
            <span className="line-clamp-2 break-words t-section font-display font-bold leading-tight text-text">{look.name}</span>
            <span className="t-meta text-text-muted">{tag ? usageText(tag) : 'For tickets, delegations and to-dos'}</span>
          </span>
        </div>
        <FormField htmlFor="label-name" label="Name" error={error}>
          <Input id="label-name" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="e.g. Electrical" autoFocus={!tag} aria-invalid={!!error} />
        </FormField>
        <LabelStylePicker color={look.color} icon={look.icon} onColor={setColor} onIcon={setIcon} />
      </form>
    </Modal>
  );
};
