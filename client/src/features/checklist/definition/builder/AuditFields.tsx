import { PeoplePicker } from '../../../../components';
import { useDepartmentsQuery } from '../../hook';
import { SelectedPeopleChips } from '../form/SelectedPeopleChips';
import { AuditUniformLists } from './AuditUniformLists';
import { HiddenPeopleNotice } from './HiddenPeopleNotice';
import { SettingSwitch } from './SettingRow';
import type { AuditSetup } from './auditLists';
import { peopleCount, splitByVisible } from './peopleSplit';

interface AuditFieldsProps {
  id: string;
  setup: AuditSetup;
  onChange: (patch: Partial<AuditSetup>) => void;
  storeIds?: string[];
  /** Everyone in the picked stores, or null while no store is picked. */
  validPersonIds?: ReadonlySet<string> | null;
}

/** Sets up an Audit question: who is checked, what is ticked for them, and when a photo is needed. */
export const AuditFields = ({ id, setup, onChange, storeIds = [], validPersonIds = null }: AuditFieldsProps) => {
  const { data: departments = [] } = useDepartmentsQuery();
  const { shown, hidden } = splitByVisible(setup.auditUserIds, validPersonIds);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="t-label">Who gets audited</span>
        {hidden.length > 0 && (
          <HiddenPeopleNotice
            message={`${peopleCount(hidden.length)} ${hidden.length === 1 ? 'is' : 'are'} not in the selected stores.`}
            onRemove={() => onChange({ auditUserIds: shown })}
          />
        )}
        <PeoplePicker
          title="Who gets audited"
          storeIds={storeIds}
          departments={departments}
          selected={shown}
          onChange={(ids) => onChange({ auditUserIds: [...hidden, ...ids] })}
        />
        <SelectedPeopleChips ids={shown} label="People to audit" onRemove={(personId) => onChange({ auditUserIds: setup.auditUserIds.filter((x) => x !== personId) })} />
      </div>
      <AuditUniformLists setup={setup} onChange={onChange} personIds={shown} />
      <SettingSwitch
        id={`audit-photo-${id}`}
        label="Photo only when something is missing"
        hint={setup.auditPhotoOnlyOnMiss ? 'No photo for people with everything ticked, so there is less proof.' : 'Everyone needs a photo.'}
        checked={setup.auditPhotoOnlyOnMiss}
        onChange={(auditPhotoOnlyOnMiss) => onChange({ auditPhotoOnlyOnMiss })}
      />
    </div>
  );
};
