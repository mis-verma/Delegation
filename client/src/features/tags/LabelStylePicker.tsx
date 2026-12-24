import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LABEL_COLORS, labelSolidClass } from '../../lib/labelColors';
import { LABEL_ICONS } from '../../lib/labelIcons';

interface ChoiceProps {
  name: string;
  active: boolean;
  onPick: () => void;
  children: ReactNode;
}

const Choice = ({ name, active, onPick, children }: ChoiceProps) => (
  <button
    type="button"
    role="radio"
    aria-checked={active}
    aria-label={name}
    title={name}
    onClick={onPick}
    className="group flex h-9 w-full cursor-pointer items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 pointer-coarse:h-11 [-webkit-tap-highlight-color:transparent]"
  >
    {children}
  </button>
);

interface IconGridProps {
  label: string;
  /** Empty when nothing is picked. */
  icon: string;
  /** Fill behind the picked icon. */
  solid: string;
  onIcon: (key: string) => void;
}

export const IconGrid = ({ label, icon, solid, onIcon }: IconGridProps) => (
  <div role="radiogroup" aria-label={label} className="grid grid-cols-6 @2xs:grid-cols-8 @sm:grid-cols-12">
    {LABEL_ICONS.map(({ key, name, icon: Icon }) => (
      <Choice key={key} name={name} active={key === icon} onPick={() => onIcon(key)}>
        <span
          className={cn(
            'flex size-8 items-center justify-center rounded-full transition-[background-color,color,scale] duration-150 ease-out group-active:scale-90',
            key === icon ? cn('text-white', solid) : 'text-text-secondary group-hover:bg-surface-hover group-hover:text-text',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </Choice>
    ))}
  </div>
);

interface LabelStylePickerProps {
  color: string;
  icon: string;
  onColor: (key: string) => void;
  onIcon: (key: string) => void;
}

/** Colour and icon of a label. The chosen icon sits on the chosen colour, so the grid itself shows the result. */
export const LabelStylePicker = ({ color, icon, onColor, onIcon }: LabelStylePickerProps) => (
  <div className="@container flex flex-col gap-3">
    <div className="flex flex-col gap-1.5">
      <span className="t-label">Colour</span>
      <div role="radiogroup" aria-label="Label colour" className="grid grid-cols-6 @sm:grid-cols-12">
        {LABEL_COLORS.map((c) => (
          <Choice key={c.key} name={c.name} active={c.key === color} onPick={() => onColor(c.key)}>
            <span
              className={cn(
                'flex size-6 items-center justify-center rounded-full text-white transition-[scale,box-shadow] duration-150 ease-out group-hover:scale-110 group-active:scale-95',
                c.dot,
                c.key === color && 'ring-2 ring-primary-600 ring-offset-2 ring-offset-surface dark:ring-primary-300',
              )}
            >
              {c.key === color && <Check className="size-3.5" />}
            </span>
          </Choice>
        ))}
      </div>
    </div>
    <div className="flex flex-col gap-1.5">
      <span className="t-label">Icon</span>
      <IconGrid label="Label icon" icon={icon} solid={labelSolidClass({ name: icon, color })} onIcon={onIcon} />
    </div>
  </div>
);
