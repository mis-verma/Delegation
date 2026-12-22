import { memo, useMemo, type MouseEvent } from 'react';
import { Check, Store, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AvatarStack, DepartmentChip } from '../../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, NUM_CLASS, FIRST_COL_WIDTH_CLASS } from '../../../components/dataTable';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { plural, smallRateToneClass } from '../checklistDisplay';
import { DefinitionActions } from './DefinitionActions';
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
    : <span className={cn('font-bold tabular-nums', value === 100 ? 'text-success' : smallRateToneClass(value))}>{value}%</span>;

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
    {selectionMode && <SelectBox selected={selected} label={`Select ${definition.name}`} />}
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

const TableRow = memo(({ definition, selectionMode, selected, onToggle, onOpen }: { definition: ChecklistDefinition; selectionMode: boolean; selected: boolean; onToggle: (id: string) => void; onOpen: (id: string) => void }) => {
  const { remove, isDeleting } = useDefinitionDelete(definition);
  const firstDepartment = definition.departmentNames[0];
  const moreDepartments = definition.departmentNames.length - 1;
  return (
    <tr className={cn(TR_CLASS, 'cursor-default transition-colors duration-150 hover:bg-surface-hover/60 even:bg-surface-hover/30', selected && 'bg-primary-500/5 hover:bg-primary-500/8', isDeleting && 'pointer-events-none opacity-50')}>
      <td className={cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS)}>
        <NameCell definition={definition} selectionMode={selectionMode} selected={selected} onToggle={() => onToggle(definition.id)} onOpen={() => onOpen(definition.id)} />
      </td>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{longScheduleLabel(definition)}</td>
      <td className={cn(TD_CLASS, NUM_CLASS)}>{definition.storeIds.length}</td>
      <td className={cn(TD_CLASS, NUM_CLASS)}>{definition.items.length}</td>
      <td className={TD_CLASS}>
        {firstDepartment ? (
          <span className="flex items-center gap-1.5">
            <DepartmentChip name={firstDepartment} />
            {moreDepartments > 0 && <span className="t-meta tabular-nums text-text-muted">+{moreDepartments}</span>}
          </span>
        ) : (
          <span className="text-text-muted">{definition.assigneeIds.length === 0 ? 'Nobody yet' : 'None'}</span>
        )}
      </td>
      <td className={TD_CLASS}><StatusDot definition={definition} /></td>
      <td className={cn(TD_CLASS, NUM_CLASS)}><RateText value={rateOf(definition)} /></td>
      <td className={TD_CLASS}>{selectionMode ? null : <DefinitionActions definition={definition} onDelete={() => { void remove(); }} deleting={isDeleting} compact />}</td>
    </tr>
  );
});
TableRow.displayName = 'DefinitionTableRow';

export const ChecklistDefinitionTable = memo(({ definitions, selectionMode, selection, onToggleSelected, onOpen }: DefinitionViewProps) => (
  <div className={TABLE_FRAME_CLASS}>
    <table className="w-full min-w-[52rem] border-collapse">
      <caption className="sr-only">Recurring checklists</caption>
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>Checklist</th>
          <th scope="col" className={TH_CLASS}>Repeats</th>
          <th scope="col" className={cn(TH_CLASS, 'text-right')}>Stores</th>
          <th scope="col" className={cn(TH_CLASS, 'text-right')}>Questions</th>
          <th scope="col" className={TH_CLASS}>Department</th>
          <th scope="col" className={TH_CLASS}>Status</th>
          <th scope="col" className={cn(TH_CLASS, 'text-right')}>Completion</th>
          <th scope="col" className={TH_CLASS}><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {definitions.map((d) => (
          <TableRow key={d.id} definition={d} selectionMode={selectionMode} selected={selection.has(d.id)} onToggle={onToggleSelected} onOpen={onOpen} />
        ))}
      </tbody>
    </table>
  </div>
));
ChecklistDefinitionTable.displayName = 'ChecklistDefinitionTable';

const CompletionMeter = ({ value }: { value: number | null }) => (
  <span className="flex shrink-0 items-center gap-2" title={value === null ? 'No runs yet' : `${value}% done on the latest run`}>
    {value !== null && (
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-border/70 sm:w-16" aria-hidden="true">
        <span className={cn('block h-full rounded-full', value === 100 ? 'bg-success' : value >= 40 ? 'bg-primary-500' : 'bg-danger')} style={{ width: `${value}%` }} />
      </span>
    )}
    <span className="t-meta font-display"><RateText value={value} />{value !== null && <span className="text-text-muted"> done</span>}</span>
  </span>
);

/** One fact with the same round icon its builder step has. */
const CardFact = ({ icon, tone, children }: { icon: LucideIcon; tone: string; children: string }) => (
  <span className="flex min-w-0 items-center gap-1.5 t-meta font-medium text-text-secondary">
    <RoundIcon icon={icon} tone={tone} className="size-5 [&>svg]:size-3" />
    <span className="line-clamp-2 min-w-0">{children}</span>
  </span>
);

const [, SCHEDULE_STEP, QUESTIONS_STEP] = STEPS;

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

const ListRow = memo(({ definition, people, selectionMode, selected, onToggle, onOpen }: { definition: ChecklistDefinition; people?: ReadonlyMap<string, AssigneeFace>; selectionMode: boolean; selected: boolean; onToggle: (id: string) => void; onOpen: (id: string) => void }) => {
  const { remove, isDeleting } = useDefinitionDelete(definition);
  const state = definitionState(definition);
  const schedule = longScheduleLabel(definition);
  const stores = definition.storeIds.length;
  const questions = definition.items.length;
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
        <div className="flex min-h-9 min-w-0 flex-1 items-center">
          <NameCell
            definition={definition}
            selectionMode={selectionMode}
            selected={selected}
            onToggle={() => onToggle(definition.id)}
            onOpen={() => onOpen(definition.id)}
            stretch
          />
        </div>
        {selectionMode ? null : <DefinitionActions definition={definition} onDelete={() => { void remove(); }} deleting={isDeleting} compact />}
      </div>

      <div className="flex flex-col gap-2">
        <CardFact icon={SCHEDULE_STEP.icon} tone={SCHEDULE_STEP.tone}>{schedule}</CardFact>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <CardFact icon={Store} tone="bg-vivid-sky">{plural(stores, 'store')}</CardFact>
          <CardFact icon={QUESTIONS_STEP.icon} tone={QUESTIONS_STEP.tone}>{plural(questions, 'question')}</CardFact>
        </div>
      </div>

      {/* The toggle above already says active or paused, so only a draft gets a pill. */}
      <div className="mt-auto flex min-h-11 min-w-0 items-center justify-between gap-3 border-t border-border/50 pt-2">
        {state === 'draft' ? <DefinitionStatePill state={state} /> : <CompletionMeter value={rateOf(definition)} />}
        <AssigneeFaces ids={definition.assigneeIds} people={people} />
      </div>
    </li>
  );
});
ListRow.displayName = 'DefinitionListRow';

export const ChecklistDefinitionRows = memo(({ definitions, people, selectionMode, selection, onToggleSelected, onOpen }: DefinitionViewProps) => (
  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {definitions.map((d) => (
      <ListRow key={d.id} definition={d} people={people} selectionMode={selectionMode} selected={selection.has(d.id)} onToggle={onToggleSelected} onOpen={onOpen} />
    ))}
  </ul>
));
ChecklistDefinitionRows.displayName = 'ChecklistDefinitionRows';
