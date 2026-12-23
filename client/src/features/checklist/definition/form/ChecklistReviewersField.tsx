import { useState } from 'react';
import { Globe2, ShieldCheck } from 'lucide-react';
import { PeoplePicker, ToggleChip } from '../../../../components';
import { useAssignableUsersQuery, useDepartmentsQuery } from '../../hook';
import { SelectedPeopleChips } from './SelectedPeopleChips';

interface ChecklistReviewersFieldProps {
  storeIds: string[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

export const ChecklistReviewersField = ({ storeIds, selected, onChange }: ChecklistReviewersFieldProps) => {
  const { data: allDepartments = [] } = useDepartmentsQuery();
  const [anywhere, setAnywhere] = useState(false);
  const everyone = useAssignableUsersQuery();
  const pcIds = (everyone.data ?? []).filter((u) => u.role === 'PC').map((u) => u.id);
  const hasAllPc = pcIds.length > 0 && pcIds.every((id) => selected.includes(id));

  return (
    <div role="group" aria-label="People who can approve" className="flex w-full flex-col gap-4">
      <PeoplePicker
        title="Who can approve"
        placeholder="Add people"
        storeIds={anywhere ? undefined : storeIds}
        selected={selected}
        onChange={onChange}
        departments={allDepartments}
        tools={(
          <div className="flex flex-wrap items-center gap-2">
            <ToggleChip on={anywhere} onClick={() => setAnywhere((v) => !v)}>
              <Globe2 size={14} aria-hidden />
              People from every store
            </ToggleChip>
            {pcIds.length > 0 && !hasAllPc && (
              <ToggleChip on={false} onClick={() => onChange([...new Set([...selected, ...pcIds])])}>
                <ShieldCheck size={14} aria-hidden />
                Add all PC
              </ToggleChip>
            )}
          </div>
        )}
      />
      <SelectedPeopleChips ids={selected} label="Added people" onRemove={(id) => onChange(selected.filter((x) => x !== id))} />
    </div>
  );
};
