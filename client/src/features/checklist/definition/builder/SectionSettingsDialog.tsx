import { useState } from 'react';
import { Building2 } from 'lucide-react';
import { Button, Modal } from '../../../../components';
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
      icon={<Building2 className="size-5" />}
      title={`Settings for ${section}`}
      description="Applies to every question in this section."
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
          <Button variant="ghost" onClick={onClose} className="w-full sm:w-auto pointer-coarse:h-11">Cancel</Button>
          <Button onClick={save} className="w-full sm:w-auto pointer-coarse:h-11">Save section</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="section-floor" className="t-label">
            Floor
          </label>
          <input
            id="section-floor"
            type="text"
            value={floor}
            maxLength={FLOOR_MAX}
            onChange={(e) => setFloor(e.target.value)}
            placeholder="For example: Floor 1, Ground, Basement"
            className="field-box"
          />
          <p className="t-meta text-text-muted">
            Leave blank if the checklist is on one floor.
          </p>
        </div>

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
