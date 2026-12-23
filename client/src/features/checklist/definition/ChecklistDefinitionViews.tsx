import { memo, useMemo, type MouseEvent } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AvatarStack, DepartmentChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, NUM_CLASS, FIRST_COL_WIDTH_CLASS } from '../../../components/dataTable';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { plural, smallRateToneClass } from '../checklistDisplay';
import { DefinitionActions, DefinitionMenu, NobodyYet } from './DefinitionActions';
import { storesLabel } from './list/storesLabel';
import { useDefinitionDelete } from './useDefinitionDelete';
import { compactScheduleLabel, longScheduleLabel } from './scheduleLabel';
import { definitionState } from './definitionState';
import { DefinitionStatePill } from './DefinitionStatePill';

export interface AssigneeFace {
  name: string;
  src?: string | null;
}

export interface DefinitionViewProps {
  definitions: readonly ChecklistDefinition[];
  /** Assignable people by id, for the faces on each card. Ids not in the map (left or deactivated) are skipped. */
  people?: ReadonlyMap<string, AssigneeFace>;
  storeNames: ReadonlyMap<string, string>;
  selectionMode: boolean;
  selection: ReadonlySet<string>;
  onToggleSelected: (id: string) => void;
  onOpen: (id: string) => void;
}

const SelectBox = ({ selected, label }: { selected: boolean; label: string }) => (
  <span
    role="checkbox"
    aria-checked={selected}
    aria-label={label}
    className={cn(
      'flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-150',
      selected ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover text-transparent',
    )}
  >
    <Check size={14} aria-hidden />
  </span>
);

const rateOf = (d: ChecklistDefinition): number | null => d.currentRate ?? d.completionRate;

const RateText = ({ value }: { value: number | null }) =>
  value === null
    ? <span className="text-text-muted">No runs yet</span>
    : <span className={cn('font-bold tabular-nums', smallRateToneClass(value))}>{value}%</span>;

export const StatusDot = ({ definition }: { definition: ChecklistDefinition }) => (
  <DefinitionStatePill state={definitionState(definition)} />
);

const NameCell = ({ definition, selectionMode, selected, onToggle, onOpen }: {
  definition: ChecklistDefinition;
  selectionMode: boolean;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) => (
  <div className="flex min-w-0 items-start gap-3">
    {selectionMode && <SelectBox selected={selected} label={`Select ${definition.name}`} />}
    <button
      type="button"
      onClick={selectionMode ? onToggle : onOpen}
      aria-pressed={selectionMode ? selected : undefined}
      title={definition.name}
      className="min-w-0 cursor-pointer break-words text-left text-sm font-display font-bold leading-snug text-text outline-none line-clamp-2 focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      {definition.name}
    </button>
  </div>
);

const TableRow = memo(({ definition, storeNames, selectionMode, selected, onToggle, onOpen }: { definition: ChecklistDefinition; storeNames: ReadonlyMap<string, string>; selectionMode: boolean; selected: boolean; onToggle: (id: string) => void; onOpen: (id: string) => void }) => {
  const { remove, isDeleting } = useDefinitionDelete(definition);
  const firstDepartment = definition.departmentNames[0];
  const moreDepartments = definition.departmentNames.length - 1;
  return (
    <tr className={cn(TR_CLASS, 'cursor-default transition-colors duration-150 hover:bg-surface-hover/60 even:bg-surface-hover/30', selected && 'bg-primary-500/5 hover:bg-primary-500/8', isDeleting && 'pointer-events-none opacity-50')}>
      <td className={cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS)}>
        <NameCell definition={definition} selectionMode={selectionMode} selected={selected} onToggle={() => onToggle(definition.id)} onOpen={() => onOpen(definition.id)} />
      </td>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{longScheduleLabel(definition)}</td>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{storesLabel(definition.storeIds, storeNames)}</td>
      <td className={cn(TD_CLASS, NUM_CLASS)}>{definition.items.length}</td>
      <td className={TD_CLASS}>
        {firstDepartment ? (
          <span className="flex items-center gap-1.5">
            <DepartmentChip name={firstDepartment} />
            {moreDepartments > 0 && <span className="t-meta tabular-nums text-text-muted">+{moreDepartments}</span>}
          </span>
        ) : definition.assigneeIds.length > 0 ? (
          <span className="text-text-muted">None</span>
        ) : selectionMode ? (
          <span className="text-text-muted">Nobody yet</span>
        ) : (
          <NobodyYet definition={definition} />
        )}
      </td>
      <td className={TD_CLASS}><StatusDot definition={definition} /></td>
      <td className={cn(TD_CLASS, NUM_CLASS)}><RateText value={rateOf(definition)} /></td>
      <td className={TD_CLASS}>{selectionMode ? null : <DefinitionActions definition={definition} onDelete={() => { void remove(); }} deleting={isDeleting} />}</td>
    </tr>
  );
});
TableRow.displayName = 'DefinitionTableRow';

export const ChecklistDefinitionTable = memo(({ definitions, storeNames, selectionMode, selection, onToggleSelected, onOpen }: DefinitionViewProps) => (
  <div className={TABLE_FRAME_CLASS}>
    <table className="w-full min-w-[52rem] border-collapse">
      <caption className="sr-only">Recurring checklists</caption>
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>Checklist</th>
          <th scope="col" className={TH_CLASS}>Repeats</th>
          <th scope="col" className={TH_CLASS}>Stores</th>
          <th scope="col" className={cn(TH_CLASS, 'text-right')}>Questions</th>
          <th scope="col" className={TH_CLASS}>Department</th>
          <th scope="col" className={TH_CLASS}>Status</th>
          <th scope="col" className={cn(TH_CLASS, 'text-right')}>Completion</th>
          <th scope="col" className={TH_CLASS}><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {definitions.map((d) => (
          <TableRow key={d.id} definition={d} storeNames={storeNames} selectionMode={selectionMode} selected={selection.has(d.id)} onToggle={onToggleSelected} onOpen={onOpen} />
        ))}
      </tbody>
    </table>
  </div>
));
ChecklistDefinitionTable.displayName = 'ChecklistDefinitionTable';

const ringTone = (value: number) => {
  const tone = smallRateToneClass(value);
  return tone === 'text-text-secondary' ? 'text-primary-500' : tone;
};

/** How much of the latest run was done: a thin ring with the figure inside. */
const CompletionRing = ({ value }: { value: number }) => (
  <span role="img" aria-label={`${value}% done on the latest run`} title={`${value}% done on the latest run`} className="relative flex size-11 shrink-0 sm:size-12 items-center justify-center">
    <svg viewBox="0 0 48 48" fill="none" strokeWidth="3" className="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx="24" cy="24" r="22" className="stroke-border/70" />
      {value > 0 && (
        <circle cx="24" cy="24" r="22" pathLength="100" strokeDasharray={`${value} 100`} strokeLinecap="round" stroke="currentColor" className={ringTone(value)} />
      )}
    </svg>
    <span className={cn('t-meta font-display font-bold tabular-nums', ringTone(value) === 'text-danger' ? 'text-danger' : 'text-text')}>{value}%</span>
  </span>
);

const MAX_FACES = 3;

const namesLabel = (names: readonly string[]): string => {
  if (names.length <= MAX_FACES) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, MAX_FACES).join(', ')} and ${names.length - MAX_FACES} more`;
};

// Who fills the checklist in: round photos (initials when there is no photo), the first three and a "+n".
const AssigneeFaces = ({ ids, people }: { ids: readonly string[]; people?: ReadonlyMap<string, AssigneeFace> }) => {
  const faces = useMemo(
    () => (people ? ids.flatMap((id) => { const p = people.get(id); return p ? [p] : []; }) : []),
    [ids, people],
  );
  if (faces.length === 0) return null;
  const label = `Assigned to ${namesLabel(faces.map((f) => f.name))}`;
  return (
    <span role="img" aria-label={label} title={label} className="flex shrink-0">
      <AvatarStack people={faces} max={MAX_FACES} size="sm" className="-space-x-1" />
    </span>
  );
};

const ListRow = memo(({ definition, people, storeNames, selectionMode, selected, onToggle, onOpen }: { definition: ChecklistDefinition; people?: ReadonlyMap<string, AssigneeFace>; storeNames: ReadonlyMap<string, string>; selectionMode: boolean; selected: boolean; onToggle: (id: string) => void; onOpen: (id: string) => void }) => {
  const { remove, isDeleting } = useDefinitionDelete(definition);
  const state = definitionState(definition);
  const rate = rateOf(definition);
  // The title's stretched ::after is meant to cover the card, but phone browsers send a tap on the footer text to that
  // text instead, so the card opens nothing. Handle taps on the card itself; the title button stays the keyboard path.
  // Taps on the menu and other controls are theirs, and clicks from portals (menu items, dialogs) are ignored.
  const openFromCard = (e: MouseEvent<HTMLLIElement>) => {
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target)) return;
    if (target.closest('button, a, input, label, [role="switch"], [role="menuitem"]')) return;
    if (selectionMode) onToggle(definition.id); else onOpen(definition.id);
  };
  return (
    <li onClick={openFromCard} className={cn(
      // One short row on phones, so more checklists fit; a taller card from `sm` up.
      'relative flex h-full cursor-pointer items-center gap-2 rounded-2xl border border-border/70 bg-surface py-2.5 pl-3 pr-1.5 sm:flex-col sm:items-stretch sm:gap-3 sm:p-4',
      // Press feedback only when the card itself is pressed (its stretched title button), never when the menu is.
      'transition-[border-color,background-color,transform] duration-200 ease-out hover:border-primary-500/40 has-[[data-card-open]:active]:scale-[0.985]',
      selected && 'border-primary-500 bg-primary-500/5',
      isDeleting && 'pointer-events-none opacity-50',
    )}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-none sm:gap-1">
        <div className="flex items-center gap-2 sm:min-h-6 sm:pr-8">
          <span title={longScheduleLabel(definition)} className="min-w-0 t-meta font-display font-semibold text-primary-700 sm:flex-1 dark:text-primary-300">{compactScheduleLabel(definition)}</span>
          {/* Active is the normal case, so only a draft or a paused checklist says what it is. On phones "Add people" says draft. */}
          {state !== 'live' && <DefinitionStatePill state={state} className={state === 'draft' ? 'max-sm:hidden' : 'max-sm:h-5'} />}
        </div>
        <button
          type="button"
          onClick={selectionMode ? () => onToggle(definition.id) : () => onOpen(definition.id)}
          aria-pressed={selectionMode ? selected : undefined}
          title={definition.name}
          data-card-open
          className={cn(
            'min-w-0 cursor-pointer break-words text-left t-card font-display font-bold leading-snug outline-none line-clamp-2',
            'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/40',
            state === 'paused' ? 'text-text-secondary' : 'text-text',
          )}
        >
          {definition.name}
        </button>
        <span className="t-meta text-text-muted">{storesLabel(definition.storeIds, storeNames)}, {plural(definition.items.length, 'question')}</span>
      </div>

      <div className="flex shrink-0 items-center gap-3 sm:mt-auto sm:min-h-12">
        {state === 'draft' ? (selectionMode ? null : <NobodyYet definition={definition} />) : (
          <>
            <span className="hidden sm:flex"><AssigneeFaces ids={definition.assigneeIds} people={people} /></span>
            <span className="ml-auto flex">{rate === null ? <span className="t-meta text-text-muted">No runs yet</span> : <CompletionRing value={rate} />}</span>
          </>
        )}
      </div>

      {selectionMode ? (
        <span className="flex px-2 sm:absolute sm:right-4 sm:top-4 sm:px-0"><SelectBox selected={selected} label={`Select ${definition.name}`} /></span>
      ) : (
        <span className="z-10 flex sm:absolute sm:right-1.5 sm:top-2.5 sm:pointer-coarse:top-1.5"><DefinitionMenu definition={definition} onDelete={() => { void remove(); }} deleting={isDeleting} withPause /></span>
      )}
    </li>
  );
});
ListRow.displayName = 'DefinitionListRow';

export const ChecklistDefinitionRows = memo(({ definitions, people, storeNames, selectionMode, selection, onToggleSelected, onOpen }: DefinitionViewProps) => (
  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
    {definitions.map((d) => (
      <ListRow key={d.id} definition={d} people={people} storeNames={storeNames} selectionMode={selectionMode} selected={selection.has(d.id)} onToggle={onToggleSelected} onOpen={onOpen} />
    ))}
  </ul>
));
ChecklistDefinitionRows.displayName = 'ChecklistDefinitionRows';
