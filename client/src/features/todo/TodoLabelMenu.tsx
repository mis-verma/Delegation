import { useState, type ReactNode } from 'react';
import { Button, LabelDisc } from '../../components';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { OptionList } from '../../components/dropdown/OptionList';
import type { Tag } from '../../api/tags';

const MAX_LABELS = 12;

interface TodoLabelMenuProps {
  tags: Tag[];
  value: string[];
  onChange: (ids: string[]) => void;
  trigger: ReactNode;
}

/** Tick the labels a new to-do starts with. */
export const TodoLabelMenu = ({ tags, value, onChange, trigger }: TodoLabelMenuProps) => {
  const [open, setOpen] = useState(false);
  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((other) => other !== id));
    else if (value.length < MAX_LABELS) onChange([...value, id]);
  };

  return (
    <PickerShell
      bare
      list
      align="end"
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title="Labels"
      popoverClassName="w-64"
      sheetFooter={
        <Button variant="primary" onClick={() => setOpen(false)} className="h-11 w-full font-display">
          {value.length ? `Done, ${value.length} selected` : 'Done'}
        </Button>
      }
    >
      <OptionList
        multiple
        options={tags.map((tag) => ({ value: tag.id, label: tag.name, lead: <LabelDisc tag={tag} /> }))}
        selected={value}
        onToggle={toggle}
        searchable={tags.length > 7}
        searchPlaceholder="Search labels…"
      />
    </PickerShell>
  );
};
