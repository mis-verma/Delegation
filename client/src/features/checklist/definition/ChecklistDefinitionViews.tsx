import { memo, useMemo, type MouseEvent } from 'react';
import { Check, ClipboardList, Store, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AvatarStack, DepartmentChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, NUM_CLASS, FIRST_COL_WIDTH_CLASS } from '../../../components/dataTable';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { plural, smallRateToneClass } from '../checklistDisplay';
import { DefinitionActions, DefinitionMenu, DefinitionToggle, NobodyYet } from './DefinitionActions';
import { CHECKLIST_ICON_MAP } from './checklistIconMap';
import { storesLabel } from './list/storesLabel';
import { useDefinitionDelete } from './useDefinitionDelete';
import { longScheduleLabel } from './scheduleLabel';
import { definitionState } from './definitionState';
import { DefinitionStatePill } from './DefinitionStatePill';
import { RoundIcon } from './builder/BuilderSection';
import { STEPS } from './builder/builderModel';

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

const NameCell = ({ definition, selectionMode, selected, onToggle, onOpen, stretch = false }: {
  definition: ChecklistDefinition;
  selectionMode: boolean;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  stretch?: boolean;
}) => (
  <div className="flex min-w-0 items-start gap-3">
    {selectionMode && !stretch && <SelectBox selected={selected} label={`Select ${definition.name}`} />}
    <button
      type="button"
      onClick={selectionMode ? onToggle : onOpen}
      aria-pressed={selectionMode ? selected : undefined}
      title={definition.name}
      data-card-open={stretch || undefined}
      className={cn(
        'min-w-0 break-words text-sm font-display font-bold leading-snug text-text line-clamp-2',
        'cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40',
        stretch && 'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/40',
      )}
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

const barTone = (value: number) => {
  const tone = smallRateToneClass(value);
  return tone === 'text-success' ? 'bg-success' : tone === 'text-danger' ? 'bg-danger' : 'bg-primary-500';
};

const CompletionMeter = ({ value }: { value: number | null }) => (
  <span className="flex min-h-5 items-center gap-3 t-meta font-display" title={value === null ? 'No runs yet' : `${value}% done on the latest run`}>
    {value !== null && (
      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-border/70" aria-hidden="true">
        <span className={cn('block h-full rounded-full', barTone(value))} style={{ width: `${value}%` }} />
      </span>
    )}
    <span className="shrink-0"><RateText value={value} />{value !== null && <span className="text-text-muted"> done</span>}</span>
  </span>
);

/** One fact with the same round icon its builder step has. */
const CardFact = ({ icon, tone, children }: { icon: LucideIcon; tone: string; children: string }) => (
  <span className="flex min-w-0 items-center gap-1.5 t-meta font-medium text-text-secondary">
    <RoundIcon icon={icon} tone={tone} className="size-5 [&>svg]:size-3" />
    <span className="line-clamp-2 min-w-0">{children}</span>
  </span>
);

const QUESTIONS_STEP = STEPS[2];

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
  const Icon = CHECKLIST_ICON_MAP[definition.icon] ?? ClipboardList;
  // The title's stretched ::after is meant to cover the card, but phone browsers send a tap on the footer text to that
  // text instead, so the card opens nothing. Handle taps on the card itself; the title button stays the keyboard path.
  // Taps on the toggle, menu and other controls are theirs, and clicks from portals (menu items, dialogs) are ignored.
  const openFromCard = (e: MouseEvent<HTMLLIElement>) => {
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target)) return;
    if (target.closest('button, a, input, label, [role="switch"], [role="menuitem"]')) return;
    if (selectionMode) onToggle(definition.id); else onOpen(definition.id);
  };
  return (
    <li onClick={openFromCard} className={cn(
      'relative flex h-full cursor-pointer flex-col gap-2.5 rounded-2xl border border-border bg-surface p-3 sm:gap-3 sm:p-4',
      // Press feedback only when the card itself is pressed (its stretched title button), never when the toggle or menu is.
      'transition-[border-color,background-color,transform] duration-200 ease-out hover:border-primary-500/40 has-[[data-card-open]:active]:scale-[0.985]',
      selected && 'border-primary-500 bg-primary-500/5',
      isDeleting && 'pointer-events-none opacity-50',
    )}>
      <div className="flex items-start gap-3">
        {selectionMode ? (
          <span className="flex size-10 shrink-0 items-center justify-center"><SelectBox selected={selected} label={`Select ${definition.name}`} /></span>
        ) : (
          <span
            className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', state === 'live' ? 'bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300' : 'bg-surface-hover text-text-muted')}
            aria-hidden="true"
          >
            <Icon className="size-5" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <NameCell definition={definition} selectionMode={selectionMode} selected={selected} onToggle={() => onToggle(definition.id)} onOpen={() => onOpen(definition.id)} stretch />
          <span className="t-meta text-text-secondary">{longScheduleLabel(definition)}</span>
        </div>
        {!selectionMode && <span className="-mr-2 -mt-1.5 flex"><DefinitionMenu definition={definition} onDelete={() => { void remove(); }} deleting={isDeleting} /></span>}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CardFact icon={Store} tone="bg-vivid-sky">{storesLabel(definition.storeIds, storeNames)}</CardFact>
        <CardFact icon={QUESTIONS_STEP.icon} tone={QUESTIONS_STEP.tone}>{plural(definition.items.length, 'question')}</CardFact>
      </div>
      {state !== 'draft' && <CompletionMeter value={rateOf(definition)} />}

      <div className="mt-auto flex min-h-11 min-w-0 items-center justify-between gap-3 border-t border-border/50 pt-2">
        {selectionMode ? <DefinitionStatePill state={state} /> : <DefinitionToggle definition={definition} showState />}
        <AssigneeFaces ids={definition.assigneeIds} people={people} />
      </div>
    </li>
  );
});
ListRow.displayName = 'DefinitionListRow';

export const ChecklistDefinitionRows = memo(({ definitions, people, storeNames, selectionMode, selection, onToggleSelected, onOpen }: DefinitionViewProps) => (
  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {definitions.map((d) => (
      <ListRow key={d.id} definition={d} people={people} storeNames={storeNames} selectionMode={selectionMode} selected={selection.has(d.id)} onToggle={onToggleSelected} onOpen={onOpen} />
    ))}
  </ul>
));
ChecklistDefinitionRows.displayName = 'ChecklistDefinitionRows';
