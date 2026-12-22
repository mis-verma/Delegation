import { Input, Textarea, ToggleChip } from '../../../../components';
import { cn } from '@/lib/utils';
import { DETAIL_HEADING_CLASS } from '../../../tasks/taskFormFieldStyles';
import { CHECKLIST_ICON_MAP, CHECKLIST_ICON_KEYS } from '../checklistIconMap';
import { onRadioKeyDown } from '../builder/radioGroupKeys';
import { BuilderSection } from '../builder/BuilderSection';
import type { ChecklistIcon } from '../../../../api/checklistDefinitions';

interface ChecklistDetailsFieldsProps {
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

const ICON_TILE = {
  on: 'border-transparent bg-sky-brand text-sky-brand-ink',
  off: 'border-border/70 bg-surface text-text-muted hover:border-border-hover hover:text-text',
};

export const ChecklistDetailsFields = ({
  name,
  onNameChange,
  description,
  onDescriptionChange,
  icon,
  onIconChange,
}: ChecklistDetailsFieldsProps) => {
  const PreviewIcon = CHECKLIST_ICON_MAP[icon];
  // Ideas help start a name; once a name of their own is typed (or a saved checklist opens), they are noise.
  const showIdeas = !name.trim() || SUGGESTIONS.some((s) => s.name === name);
  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
        <BuilderSection title="Name and description" hint="What your team will see on their checklist list.">
          <div className="flex flex-col gap-1.5">
            <Input
              id="checklist-name"
              label={<>Name <span className="text-danger">*</span></>}
              labelClassName={DETAIL_HEADING_CLASS}
              placeholder="e.g. Store opening check"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              maxLength={NAME_MAX}
              autoFocus={!name && finePointer()}
            />
            {name.length >= NAME_COUNT_FROM && (
              <span className={cn('self-end t-meta font-display tabular-nums', name.length >= NAME_MAX ? 'text-danger' : 'text-text-muted')}>{name.length}/{NAME_MAX}</span>
            )}
          </div>

          {showIdeas && <div className="flex flex-col gap-2">
            <span className="t-label">Or start from an idea</span>
            <div role="group" aria-label="Name ideas" className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <ToggleChip key={s.name} on={name === s.name} onClick={() => { onNameChange(s.name); onIconChange(s.icon); }}>
                  <span title={s.name}>{s.label}</span>
                </ToggleChip>
              ))}
            </div>
          </div>}

          <Textarea
            id="checklist-description"
            label="Description"
            labelClassName={DETAIL_HEADING_CLASS}
            rows={3}
            placeholder="What it's for, and anything staff should know before they start"
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
          />
        </BuilderSection>

        <BuilderSection title="Icon" hint="Shows on the checklist card and in the app.">
          <div role="radiogroup" aria-label="Checklist icon" className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 sm:max-w-md">
            {CHECKLIST_ICON_KEYS.map((key, index) => {
              const Icon = CHECKLIST_ICON_MAP[key];
              const isSelected = icon === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`Use ${key} icon`}
                  title={key}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => onIconChange(key)}
                  onKeyDown={(e) => onRadioKeyDown(e, index, CHECKLIST_ICON_KEYS.length, (next) => onIconChange(CHECKLIST_ICON_KEYS[next]))}
                  className={cn(
                    'flex aspect-square min-h-11 cursor-pointer items-center justify-center rounded-xl border outline-none transition-colors duration-150 ease-out active:scale-95 focus-visible:ring-2 focus-visible:ring-sky-brand/40',
                    ICON_TILE[isSelected ? 'on' : 'off'],
                  )}
                >
                  <Icon size={18} strokeWidth={isSelected ? 2.5 : 2} />
                </button>
              );
            })}
          </div>
        </BuilderSection>
      </div>

      <aside aria-label="Preview" className="hidden lg:sticky lg:top-4 lg:block">
        <BuilderSection title="How it will look" hint="Updates as you type.">
          <div className="flex items-start gap-3 rounded-xl border border-border/60 bg-surface p-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-brand text-sky-brand-ink" aria-hidden="true">
              <PreviewIcon size={20} strokeWidth={2.25} />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className={cn('line-clamp-2 t-card font-display font-bold leading-snug', name.trim() ? 'text-text' : 'text-text-light')}>
                {name.trim() || 'Your checklist name'}
              </span>
              <span className={cn('line-clamp-2 t-meta font-display', description.trim() ? 'text-text-muted' : 'text-text-light')}>
                {description.trim() || 'Your description shows here.'}
              </span>
            </span>
          </div>
        </BuilderSection>
      </aside>
    </div>
  );
};
