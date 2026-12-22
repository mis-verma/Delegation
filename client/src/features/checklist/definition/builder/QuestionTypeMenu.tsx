import { Check, ChevronDown } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { QUESTION_TYPES, QUESTION_GROUPS, GROUP_TILE, questionTypeOf, type QuestionTypeEntry } from './questionTypes';
import type { ItemDraft } from '../itemDraft';

interface QuestionTypeMenuProps {
  draft: ItemDraft;
  onPick: (entry: QuestionTypeEntry) => void;
  variant?: 'pill' | 'field';
}

const TRIGGER =
  'inline-flex cursor-pointer items-center border bg-surface text-left outline-none transition-colors duration-150 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500/40 data-[state=open]:border-primary-400';

const TRIGGER_LOOK = {
  pill: { button: 'h-8 gap-1.5 rounded-full border-border/70 pl-1 pr-2.5 max-sm:h-11 pointer-coarse:h-11', tile: 'size-6 rounded-full', label: 't-meta font-semibold text-text-secondary', icon: 13 },
  field: { button: 'min-h-14 w-full gap-3 rounded-xl border-border px-3 py-2', tile: 'size-9 rounded-lg', label: 't-card font-bold text-text', icon: 17 },
} as const;

export const QuestionTypeMenu = ({ draft, onPick, variant = 'pill' }: QuestionTypeMenuProps) => {
  const current = questionTypeOf(draft);
  const Icon = current.icon;
  const look = TRIGGER_LOOK[variant];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Question type: ${current.label}. Change type`}
          className={cn(TRIGGER, look.button)}
        >
          <span className={cn('flex shrink-0 items-center justify-center', look.tile, GROUP_TILE[current.group])}>
            <Icon size={look.icon} strokeWidth={2.25} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cn('font-display', look.label)}>{current.label}</span>
            {variant === 'field' && <span className="t-meta text-text-muted">{current.hint}</span>}
          </span>
          <ChevronDown size={16} strokeWidth={2.5} className="shrink-0 text-text-light" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="w-[min(16rem,calc(100vw-2rem))] max-h-[min(70vh,28rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto">
        {QUESTION_GROUPS.map((group, gi) => (
          <div key={group.id}>
            {gi > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="t-meta font-semibold text-text-muted">{group.label}</DropdownMenuLabel>
            {QUESTION_TYPES.filter((t) => t.group === group.id).map((entry) => {
              const EntryIcon = entry.icon;
              const selected = entry.id === current.id;
              return (
                <DropdownMenuItem key={entry.id} onClick={() => !selected && onPick(entry)} className="gap-2.5 py-1.5">
                  <span className={`flex items-center justify-center size-7 rounded-lg shrink-0 ${GROUP_TILE[entry.group]}`}>
                    <EntryIcon strokeWidth={2.25} className="size-3.5! text-current!" />
                  </span>
                  <span className="flex flex-col min-w-0 flex-1">
                    <span className="text-sm font-medium text-text">{entry.label}</span>
                    <span className="t-meta text-text-muted truncate">{entry.hint}</span>
                  </span>
                  {selected && <Check strokeWidth={2.75} className="size-3.5! text-primary-600! dark:text-primary-300!" />}
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
