import { useState } from 'react';
import { Globe2, ShieldCheck } from 'lucide-react';
import { Button, ToggleChip, UserMultiSelect } from '../../../../components';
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
    <div role="group" aria-label="Reviewers" className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChip on={anywhere} onClick={() => setAnywhere((v) => !v)}>
          <Globe2 size={14} aria-hidden />
          People from every store
        </ToggleChip>
        {pcIds.length > 0 && !hasAllPc && (
          <Button variant="outline" size="sm" onClick={() => onChange([...new Set([...selected, ...pcIds])])} className="pointer-coarse:min-h-11">
            <ShieldCheck size={16} aria-hidden />
            Add all PC
          </Button>
        )}
      </div>
      <UserMultiSelect
        all={anywhere}
        storeIds={anywhere ? undefined : storeIds}
        selected={selected}
        onChange={onChange}
        departments={allDepartments}
      />
      {/* Under the list, so a new name never pushes the rows away from the finger. */}
      <SelectedPeopleChips ids={selected} label="Selected reviewers" onRemove={(id) => onChange(selected.filter((x) => x !== id))} />
    </div>
  );
};
