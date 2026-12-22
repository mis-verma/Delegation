import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Building2, ChevronDown, UsersRound } from 'lucide-react';
import { Button, Dropdown, UserMultiSelect } from '../../components';
import { userApi } from '../../api/users';
import { useDepartmentsQuery } from './hook';

interface UserBulkPickerProps {
  storeIds: string[];
  selected: string[];
  onChange: (ids: string[]) => void;
  emptyHint?: ReactNode;
  everyoneLabel?: string;
  /** The phone label for the everyone button. */
  everyoneShort?: string;
}

const LOAD_ERROR = "Couldn't load people. Try again.";

export const UserBulkPicker = ({ storeIds, selected, onChange, emptyHint, everyoneLabel = 'Select everyone at this store', everyoneShort = 'Everyone here' }: UserBulkPickerProps) => {
  const { data: allDepartments = [] } = useDepartmentsQuery();
  const departments = useMemo(() => allDepartments.filter((d) => d.isActive), [allDepartments]);
  const [loadingDeptId, setLoadingDeptId] = useState<string | null>(null);
  const [loadingEveryone, setLoadingEveryone] = useState(false);

  const selectAllInDepartment = async (departmentId: string) => {
    setLoadingDeptId(departmentId);
    try {
      const { data: deptUsers } = await userApi.getAssignable(departmentId, undefined, storeIds);
      const newIds = deptUsers.map((u) => u.id).filter((id) => !selected.includes(id));
      const deptName = departments.find((d) => d.id === departmentId)?.name ?? 'that department';
      if (newIds.length) {
        onChange([...selected, ...newIds]);
        toast.success(`Added ${newIds.length} ${newIds.length === 1 ? 'person' : 'people'} from ${deptName}`);
      } else {
        toast.info(`Everyone in ${deptName} is already selected`);
      }
    } catch {
      toast.error(LOAD_ERROR);
    } finally {
      setLoadingDeptId(null);
    }
  };

  const selectEveryone = async () => {
    setLoadingEveryone(true);
    try {
      const { data: storeUsers } = await userApi.getAssignable(undefined, undefined, storeIds);
      const newIds = storeUsers.map((u) => u.id).filter((id) => !selected.includes(id));
      if (newIds.length) {
        onChange([...selected, ...newIds]);
        toast.success(`Added ${newIds.length} ${newIds.length === 1 ? 'person' : 'people'}`);
      } else {
        toast.info('Everyone at this store is already selected');
      }
    } catch {
      toast.error(LOAD_ERROR);
    } finally {
      setLoadingEveryone(false);
    }
  };

  const departmentItems = departments.map((d) => ({ label: d.name, onClick: () => { void selectAllInDepartment(d.id); } }));

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Button variant="outline" size="sm" onClick={selectEveryone} isLoading={loadingEveryone} className="w-full pointer-coarse:min-h-11 sm:w-auto">
          {!loadingEveryone && <UsersRound size={14} className="text-text-muted shrink-0" />}
          <span className="sm:hidden">{everyoneShort}</span>
          <span className="hidden sm:inline">{everyoneLabel}</span>
        </Button>

        {departments.length > 0 && (
          <Dropdown
            align="start"
            items={departmentItems}
            trigger={
              <Button variant="outline" size="sm" isLoading={!!loadingDeptId} className="w-full pointer-coarse:min-h-11 sm:w-auto">
                {!loadingDeptId && <Building2 size={14} className="text-text-muted shrink-0" />}
                <span className="sm:hidden">A department</span>
                <span className="hidden sm:inline">Select all in a department</span>
                <ChevronDown size={16} className="text-text-muted shrink-0" />
              </Button>
            }
          />
        )}
      </div>

      <UserMultiSelect
        storeIds={storeIds}
        selected={selected}
        onChange={onChange}
        departments={allDepartments}
        emptyHint={emptyHint}
      />
    </div>
  );
};
