import { useState } from 'react';
import { Button, Input, Modal } from '../../../../components';
import { AssigneeField } from '../../../assignees/AssigneeField';
import { useAssignableUsersQuery } from '../../hook';

export interface SectionSettings {
  floor: string | null;
  sectionOwnerId: string | null;
}

interface SectionSettingsDialogProps {
  open: boolean;
  section: string;
  value: SectionSettings;
  storeIds?: string[];
  onClose: () => void;
  onSave: (next: SectionSettings) => void;
}

const FLOOR_MAX = 120;

export const SectionSettingsDialog = ({ open, section, value, storeIds, onClose, onSave }: SectionSettingsDialogProps) => {
  const [floor, setFloor] = useState(value.floor ?? '');
  const [ownerId, setOwnerId] = useState(value.sectionOwnerId ?? '');
  const { data: users = [], isPending } = useAssignableUsersQuery(undefined, storeIds?.[0]);

  const save = () => {
    onSave({ floor: floor.trim() || null, sectionOwnerId: ownerId || null });
    onClose();
  };

  return (
    <Modal hideDescriptionOnPhone
      open={open}
      onClose={onClose}
      size="md"
      title="Floor and owner"
      description={`For every question in ${section}`}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
          <Button variant="outline" onClick={onClose} className="w-full sm:w-auto pointer-coarse:h-11">Cancel</Button>
          <Button onClick={save} className="w-full sm:w-auto pointer-coarse:h-11">Save</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          id="section-floor"
          label={<>Floor <span className="font-normal text-text-muted">(optional)</span></>}
          value={floor}
          maxLength={FLOOR_MAX}
          onChange={(e) => setFloor(e.target.value)}
          placeholder="e.g. Ground floor"
        />

        <AssigneeField
          single
          selectedIds={ownerId ? [ownerId] : []}
          onChange={(ids) => setOwnerId(ids[0] ?? '')}
          users={users}
          isLoading={isPending}
          pickerTitle="Who answers for this section"
          emptyText="No one to pick from"
        />
      </div>
    </Modal>
  );
};
