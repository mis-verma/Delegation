import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { PickerShell } from '@/components/dateTime/PickerShell';
import { OptionList, type ListOption } from '@/components/dropdown/OptionList';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { QUESTION_TYPES, QUESTION_GROUPS, GROUP_TILE, questionTypeOf, type QuestionTypeEntry } from './questionTypes';
import type { ItemDraft } from '../itemDraft';

interface QuestionTypeMenuProps {
  draft: ItemDraft;
  onPick: (entry: QuestionTypeEntry) => void;
  variant?: 'pill' | 'field';
}

const TRIGGER =
  'group inline-flex cursor-pointer items-center border bg-surface text-left outline-none transition-colors duration-150 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500/40 data-[state=open]:border-primary-400';

const TRIGGER_LOOK = {
  pill: { button: 'h-9 gap-1.5 rounded-lg border-border/70 pl-1.5 pr-2.5 max-sm:h-11 pointer-coarse:h-11', tile: 'size-6 rounded-full', label: 'text-sm font-semibold text-text', icon: 14 },
  field: { button: 'min-h-14 w-full gap-3 rounded-xl border-border px-3 py-2', tile: 'size-9 rounded-full', label: 't-card font-bold text-text', icon: 18 },
} as const;

const TypeTile = ({ entry }: { entry: QuestionTypeEntry }) => {
  const Icon = entry.icon;
  return (
    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', GROUP_TILE[entry.group])} aria-hidden="true">
      <Icon className="size-3.5! text-white!" />
    </span>
  );
};

const PHONE_OPTIONS: ListOption[] = QUESTION_GROUPS.flatMap((group) =>
  QUESTION_TYPES.filter((entry) => entry.group === group.id).map((entry) => ({
    value: entry.id, label: entry.label, hint: entry.hint, group: group.label, lead: <TypeTile entry={entry} />,
  })));

export const QuestionTypeMenu = ({ draft, onPick, variant = 'pill' }: QuestionTypeMenuProps) => {
  const isPhone = useMediaQuery('(max-width: 639px)');
  const [open, setOpen] = useState(false);
  const current = questionTypeOf(draft);
  const Icon = current.icon;
  const look = TRIGGER_LOOK[variant];

  const trigger = (
    <button
      type="button"
      aria-label={`Question type: ${current.label}. Change type`}
      className={cn(TRIGGER, look.button)}
    >
      <span className={cn('flex shrink-0 items-center justify-center', look.tile, GROUP_TILE[current.group])}>
        <Icon size={look.icon} aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn('font-display', look.label)}>{current.label}</span>
        {variant === 'field' && <span className="t-meta text-text-muted">{current.hint}</span>}
      </span>
      <ChevronDown size={16} className="shrink-0 text-text-light transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" aria-hidden />
    </button>
  );

  if (isPhone) {
    const pick = (id: string) => {
      setOpen(false);
      const entry = QUESTION_TYPES.find((type) => type.id === id);
      if (entry && entry.id !== current.id) onPick(entry);
    };
    return (
      <PickerShell bare open={open} onOpenChange={setOpen} trigger={trigger} title="How staff answer">
        <OptionList options={PHONE_OPTIONS} selected={[current.id]} onToggle={pick} searchable={false} />
      </PickerShell>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="w-[min(16rem,calc(100vw-2rem))] max-h-[min(70vh,28rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto">
        {QUESTION_GROUPS.map((group, gi) => (
          <div key={group.id}>
            {gi > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="t-meta font-semibold text-text-muted">{group.label}</DropdownMenuLabel>
            {QUESTION_TYPES.filter((t) => t.group === group.id).map((entry) => {
              const selected = entry.id === current.id;
              return (
                <DropdownMenuItem key={entry.id} onClick={() => !selected && onPick(entry)} className="gap-2 py-1.5">
                  <TypeTile entry={entry} />
                  <span className="flex flex-col min-w-0 flex-1">
                    <span className="text-sm font-medium text-text">{entry.label}</span>
                    <span className="t-meta text-text-muted truncate">{entry.hint}</span>
                  </span>
                  {selected && <Check className="size-4! text-primary-600! dark:text-primary-300!" />}
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
