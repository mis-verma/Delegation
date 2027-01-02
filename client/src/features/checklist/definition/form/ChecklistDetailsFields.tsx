import { ClipboardCheck, Eye, Gauge, ListChecks, Type } from 'lucide-react';
import { Input, SmoothShow, Textarea, ToggleChip } from '../../../../components';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '../../../../lib/useDebouncedValue';
import { ChecklistIconTile } from '../ChecklistIconTile';
import { CHECKLIST_ICON_MAP } from '../checklistIconMap';
import { ChecklistIconField } from './ChecklistIconField';
import { BuilderColumns, BuilderSection } from '../builder/BuilderSection';
import { ChoiceTiles, type ChoiceOption } from '../builder/ChoiceTile';
import type { ChecklistIcon, ChecklistScoringMode } from '../../../../api/checklistDefinitions';

const KIND_OPTIONS: readonly ChoiceOption<ChecklistScoringMode>[] = [
  { value: 'RULE', label: 'Checklist', icon: ListChecks },
  { value: 'POINTS', label: 'Audit', icon: ClipboardCheck },
];
const KIND_NOTE: Record<ChecklistScoringMode, string> = {
  RULE: 'Regular work. It counts in everyone’s scores.',
  POINTS: 'Marks only: Yes earns 1, No earns 0. What a uniform or other team check finds missing counts in that person’s score, and needs approval.',
};

interface ChecklistDetailsFieldsProps {
  scoringMode: ChecklistScoringMode;
  onScoringModeChange: (value: ChecklistScoringMode) => void;
  name: string;
  onNameChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  icon: ChecklistIcon;
  onIconChange: (value: ChecklistIcon) => void;
}

const NAME_MAX = 191;
/** The character count shows once a name is this close to the limit. */
const NAME_COUNT_FROM = NAME_MAX - 40;

// A phone opens the keyboard on autofocus and hides half the form, so only a mouse-and-keyboard screen starts in the field.
const finePointer = () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;

const SUGGESTIONS: { name: string; icon: ChecklistIcon; label: string }[] = [
  { name: 'Store opening check', icon: 'sun', label: 'Opening' },
  { name: 'Store closing check', icon: 'moon', label: 'Closing' },
  { name: 'Cash handover', icon: 'banknote', label: 'Cash' },
  { name: 'Showcase and display check', icon: 'gem', label: 'Display' },
  { name: 'Cleaning round', icon: 'sparkles', label: 'Cleaning' },
  { name: 'Keys and locks check', icon: 'key', label: 'Keys' },
  { name: 'Stock and delivery check', icon: 'package', label: 'Stock' },
];

export const ChecklistDetailsFields = ({
  scoringMode,
  onScoringModeChange,
  name,
  onNameChange,
  description,
  onDescriptionChange,
  icon,
  onIconChange,
}: ChecklistDetailsFieldsProps) => {
  // Ideas help start a name; once a name of their own is typed (or a saved checklist opens), they are noise.
  const showIdeas = !name.trim() || SUGGESTIONS.some((s) => s.name === name);
  // The tile takes its colour from the name, so it waits for a pause in typing instead of flickering.
  const settledName = useDebouncedValue(name.trim(), 400) || 'Your checklist name';
  return (
    <BuilderColumns
      label="Preview"
      narrow="hidden"
      aside={
        <BuilderSection title="How staff see it" icon={Eye} tone="bg-vivid-sky">
          <div className="flex items-start gap-3 rounded-xl border border-border/60 p-3">
            <ChecklistIconTile icon={CHECKLIST_ICON_MAP[icon]} name={settledName} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn('line-clamp-3 break-words t-card font-display font-bold leading-snug', name.trim() ? 'text-text' : 'text-text-light')}>
                {name.trim() || 'Your checklist name'}
              </span>
              <span className="line-clamp-4 break-words t-meta text-text-muted">{description.trim() || 'Your description shows here.'}</span>
            </span>
          </div>
        </BuilderSection>
      }
    >
      <BuilderSection title="What it is" hint={KIND_NOTE[scoringMode]} icon={Gauge} tone="bg-vivid-sky">
        <ChoiceTiles label="What it is" options={KIND_OPTIONS} value={scoringMode} tone="bg-vivid-sky" onChange={onScoringModeChange} className="grid-cols-2" />
      </BuilderSection>

      <BuilderSection title="Name and description" icon={Type} tone="bg-vivid-sky">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end gap-2">
            <ChecklistIconField value={icon} onChange={onIconChange} checklistName={settledName} />
            <Input
              id="checklist-name"
              data-writing-help="on"
              label="Name"
              containerClassName="min-w-0 flex-1"
              placeholder="e.g. Store opening check"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              maxLength={NAME_MAX}
              autoFocus={!name && finePointer()}
            />
          </div>
          {name.length >= NAME_COUNT_FROM && (
            <span className={cn('self-end t-meta tabular-nums', name.length >= NAME_MAX ? 'text-danger' : 'text-text-muted')}>{name.length}/{NAME_MAX}</span>
          )}
        </div>

        <SmoothShow show={showIdeas} className="-mt-4">
          <div className="flex flex-col gap-2 pt-4">
            <span className="t-label">Quick start</span>
            <div role="group" aria-label="Name ideas" className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => {
                const Icon = CHECKLIST_ICON_MAP[s.icon];
                return (
                  <ToggleChip key={s.name} on={name === s.name} onClick={() => { onNameChange(s.name); onIconChange(s.icon); }}>
                    <Icon size={14} aria-hidden="true" />
                    <span title={s.name}>{s.label}</span>
                  </ToggleChip>
                );
              })}
            </div>
          </div>
        </SmoothShow>

        <Textarea
          id="checklist-description"
          label={<>Description <span className="font-normal text-text-muted">(optional)</span></>}
          rows={3}
          placeholder="Anything staff should know before they start"
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
        />
      </BuilderSection>
    </BuilderColumns>
  );
};
