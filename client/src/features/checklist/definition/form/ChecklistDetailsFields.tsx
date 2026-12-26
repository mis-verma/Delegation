import { ClipboardCheck, Eye, Gauge, ListChecks, Shapes, Type } from 'lucide-react';
import { Input, Textarea, ToggleChip } from '../../../../components';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '../../../../lib/useDebouncedValue';
import { ChecklistIconTile } from '../ChecklistIconTile';
import { CHECKLIST_ICON_MAP, CHECKLIST_ICON_KEYS } from '../checklistIconMap';
import { onRadioKeyDown } from '../builder/radioGroupKeys';
import { BuilderColumns, BuilderSection } from '../builder/BuilderSection';
import { ChoiceTiles, type ChoiceOption } from '../builder/ChoiceTile';
import type { ChecklistIcon, ChecklistScoringMode } from '../../../../api/checklistDefinitions';

const KIND_OPTIONS: readonly ChoiceOption<ChecklistScoringMode>[] = [
  { value: 'RULE', label: 'Checklist', hint: 'Daily work. Counts in everyone’s scores', icon: ListChecks },
  { value: 'POINTS', label: 'Audit', hint: 'Marks only: Yes = 1, No = 0. No approval', icon: ClipboardCheck },
];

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

const ICON_NAME: Partial<Record<ChecklistIcon, string>> = {
  check: 'tick', hash: 'number', gem: 'gem', brush: 'cleaning brush', package: 'box', truck: 'delivery van', banknote: 'cash',
};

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
      <BuilderSection title="What it is" icon={Gauge} tone="bg-vivid-sky">
        <ChoiceTiles label="What it is" options={KIND_OPTIONS} value={scoringMode} tone="bg-vivid-sky" onChange={onScoringModeChange} className="grid-cols-2" />
      </BuilderSection>

      <BuilderSection title="Name and description" icon={Type} tone="bg-vivid-sky">
        <div className="flex flex-col gap-1.5">
          <Input
            id="checklist-name"
            label="Name"
            placeholder="e.g. Store opening check"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            maxLength={NAME_MAX}
            autoFocus={!name && finePointer()}
          />
          {name.length >= NAME_COUNT_FROM && (
            <span className={cn('self-end t-meta tabular-nums', name.length >= NAME_MAX ? 'text-danger' : 'text-text-muted')}>{name.length}/{NAME_MAX}</span>
          )}
        </div>

        {showIdeas && (
          <div className="flex flex-col gap-2">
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
        )}

        <Textarea
          id="checklist-description"
          label={<>Description <span className="font-normal text-text-muted">(optional)</span></>}
          rows={3}
          placeholder="Anything staff should know before they start"
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
        />
      </BuilderSection>

      <BuilderSection title="Icon" icon={Shapes} tone="bg-vivid-sky">
        <div role="radiogroup" aria-label="Checklist icon" className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">
          {CHECKLIST_ICON_KEYS.map((key, index) => {
            const Icon = CHECKLIST_ICON_MAP[key];
            const isSelected = icon === key;
            const label = ICON_NAME[key] ?? key.replace('-', ' ');
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${label} icon`}
                title={label}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => onIconChange(key)}
                onKeyDown={(e) => onRadioKeyDown(e, index, CHECKLIST_ICON_KEYS.length, (next) => onIconChange(CHECKLIST_ICON_KEYS[next]))}
                className={cn(
                  'flex h-11 cursor-pointer items-center justify-center rounded-xl border outline-none transition-colors duration-150 ease-out active:scale-95 focus-visible:ring-2 focus-visible:ring-primary-500/40',
                  isSelected ? 'border-transparent bg-primary-700 text-white dark:bg-primary-600' : 'border-border/60 bg-surface text-text-secondary hover:border-border-hover hover:text-text',
                )}
              >
                <Icon size={18} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </BuilderSection>
    </BuilderColumns>
  );
};
