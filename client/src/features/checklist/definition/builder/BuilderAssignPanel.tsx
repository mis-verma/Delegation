import { useMemo } from 'react';
import { Copy, Eye, Info, PauseCircle, Users } from 'lucide-react';
import { Link } from 'react-router';
import { Button, NoticeBanner } from '../../../../components';
import { useAssignableUsersQuery, useDepartmentsQuery } from '../../hook';
import { UserBulkPicker } from '../../UserBulkPicker';
import { SelectedPeopleChips } from '../form/SelectedPeopleChips';
import { RESPONSE_MODE_ICON, RESPONSE_MODE_LABEL } from '../form/formConstants';
import { plural } from '../../checklistDisplay';
import { HiddenPeopleNotice } from './HiddenPeopleNotice';
import { BuilderColumns, BuilderSection } from './BuilderSection';
import { BuilderQuickAdd } from './BuilderQuickAdd';
import { ChoiceTiles, type ChoiceOption } from './ChoiceTile';
import { STEPS } from './builderModel';
import { SummaryFigures, SummaryLine } from './SummaryList';
import { peopleCount, splitByVisible, type StorePeople } from './useStorePeople';
import type { ChecklistResponseMode } from '../../../../api/checklistDefinitions';

interface BuilderAssignPanelProps {
  storeIds: string[];
  assigneeIds: string[];
  onAssigneeIdsChange: (ids: string[]) => void;
  responseMode: ChecklistResponseMode;
  onResponseModeChange: (mode: ChecklistResponseMode) => void;
  people: StorePeople;
}

const TONE = STEPS[4].tone;

const MODE_HINT: Record<ChecklistResponseMode, string> = {
  SHARED: 'Shared by everyone, like opening up',
  PER_DEPARTMENT: 'When each team has its own round',
  PER_USER: 'For personal checks, like uniform',
};

const MODES: readonly ChoiceOption<ChecklistResponseMode>[] = (['SHARED', 'PER_DEPARTMENT', 'PER_USER'] as const)
  .map((value) => ({ value, label: RESPONSE_MODE_LABEL[value], hint: MODE_HINT[value], icon: RESPONSE_MODE_ICON[value] }));

type Counts = { people: number; departments: number; stores: number };

const COPIES: Record<ChecklistResponseMode, (c: Counts) => number> = {
  SHARED: (c) => Math.max(1, c.stores),
  PER_DEPARTMENT: (c) => c.departments,
  PER_USER: (c) => c.people,
};

const COPIES_TEXT: Record<ChecklistResponseMode, string> = {
  SHARED: 'People at a store share one. When one person finishes it, it is done for everyone.',
  PER_DEPARTMENT: 'People in the same department share one.',
  PER_USER: 'Everyone fills in their own, and each is reviewed separately.',
};

export const BuilderAssignPanel = ({ storeIds, assigneeIds, onAssigneeIdsChange, responseMode, onResponseModeChange, people }: BuilderAssignPanelProps) => {
  const storeUsers = useAssignableUsersQuery(undefined, undefined, storeIds);
  const { data: departments = [] } = useDepartmentsQuery();
  const { shown, hidden } = splitByVisible(assigneeIds, people.storePersonIds);
  const { hidden: gone } = splitByVisible(hidden, people.activePersonIds);
  const otherStore = hidden.length - gone.length;
  const hiddenMessage = [
    gone.length > 0 && `${peopleCount(gone.length)} left or ${gone.length === 1 ? 'was' : 'were'} deactivated`,
    otherStore > 0 && `${peopleCount(otherStore)} ${otherStore === 1 ? 'is' : 'are'} not in the selected stores`,
  ].filter(Boolean).join(', ') + '. Saving drops them.';

  const departmentTotal = useMemo(() => {
    const picked = new Set(shown);
    const names = new Map(departments.map((d) => [d.id, d.name]));
    return new Set((storeUsers.data ?? []).filter((u) => picked.has(u.id)).map((u) => (u.departmentId ? names.get(u.departmentId) ?? 'Other' : 'No department'))).size;
  }, [shown, storeUsers.data, departments]);

  const peopleTotal = shown.length;
  const copies = peopleTotal === 0 ? 0 : COPIES[responseMode]({ people: peopleTotal, departments: departmentTotal, stores: storeIds.length });
  const figures = [
    { label: peopleTotal === 1 ? 'Person' : 'People', value: peopleTotal },
    { label: departmentTotal === 1 ? 'Team' : 'Teams', value: departmentTotal },
    { label: copies === 1 ? 'Checklist' : 'Checklists', value: copies },
  ];

  return (
    <BuilderColumns
      label="Summary"
      narrow="last"
      aside={
        <BuilderSection title="Each time it runs" icon={Eye} tone={TONE}>
          <SummaryFigures label="Each time it runs" figures={figures} />
          <ul className="flex flex-col gap-2" aria-live="polite">
            <SummaryLine icon={Info}>{peopleTotal === 0 ? 'Pick people to see how many checklists this makes.' : COPIES_TEXT[responseMode]}</SummaryLine>
          </ul>
        </BuilderSection>
      }
    >
      {peopleTotal === 0 && !storeUsers.isPending && (
        <NoticeBanner tone="neutral" icon={PauseCircle}>
          Nobody picked yet. You can still save it: it stays a draft and goes live once you add people.
        </NoticeBanner>
      )}
      {hidden.length > 0 && <HiddenPeopleNotice message={hiddenMessage} onRemove={() => onAssigneeIdsChange(shown)} />}

      <BuilderSection
        title="Who fills it in"
        hint={peopleTotal > 0 ? `${peopleCount(peopleTotal)} picked` : 'Pick one or more people'}
        icon={Users}
        tone={TONE}
        aside={peopleTotal > 0 && <Button variant="ghost" size="sm" onClick={() => onAssigneeIdsChange(hidden)} className="pointer-coarse:min-h-11">Clear all</Button>}
      >
        <UserBulkPicker
          storeIds={storeIds}
          selected={shown}
          onChange={(ids) => onAssigneeIdsChange([...hidden, ...ids])}
          everyoneLabel="Everyone here"
          emptyHint={
            <p className="px-2 py-2 text-sm text-text-muted">
              Nobody works at {storeIds.length === 1 ? 'this store' : 'these stores'} yet. Set each person’s store in{' '}
              <Link to="/admin/directory" className="font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800 dark:text-primary-300 dark:hover:text-primary-200">People & Teams</Link>
              , or pick a different store.
            </p>
          }
        />
        {/* Under the list, so a new name never pushes the rows away from the finger. */}
        <SelectedPeopleChips ids={shown} label="Assigned people" onRemove={(id) => onAssigneeIdsChange(assigneeIds.filter((a) => a !== id))} />
        <BuilderQuickAdd
          kinds={['person', 'department']}
          storeIds={storeIds}
          onPersonCreated={(person) => onAssigneeIdsChange(assigneeIds.includes(person.id) ? assigneeIds : [...assigneeIds, person.id])}
        />
      </BuilderSection>

      <BuilderSection title="How many checklists" hint={copies > 0 ? `${plural(copies, 'checklist')} each time it runs` : undefined} icon={Copy} tone={TONE}>
        <ChoiceTiles label="How many checklists" options={MODES} value={responseMode} tone={TONE} onChange={onResponseModeChange} className="grid-cols-1 @2xl/step:grid-cols-3" />
      </BuilderSection>
    </BuilderColumns>
  );
};
