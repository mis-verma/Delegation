import { useId, useMemo, useState, type ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Building2, Check, ChevronDown, ChevronUp, Copy, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Dropdown, Input, type DropdownAction } from '../../../../components';
import { plural } from '../../checklistDisplay';
import type { ItemDraft } from '../itemDraft';
import type { SectionId } from '../itemSections';
import { useEmbeddedBuilder } from './embeddedBuilder';
import { SectionSettingsDialog, type SectionSettings } from './SectionSettingsDialog';

export interface SectionActions {
  rename: (next: string) => void;
  remove: () => void;
  duplicate: () => void;
  saveSettings: (next: SectionSettings) => void;
  moveUp?: () => void;
  moveDown?: () => void;
}

interface QuestionSectionProps {
  id: SectionId;
  title: string;
  items: ItemDraft[];
  otherSectionNames: string[];
  isActive: boolean;
  onSelect: () => void;
  onAddQuestion: () => void;
  renderRow: (draft: ItemDraft) => ReactNode;
  bare?: boolean;
  settings?: SectionSettings;
  storeIds?: string[];
  actions?: SectionActions;
}

const NO_SETTINGS: SectionSettings = { floor: null, sectionOwnerId: null };

const RenameField = ({ title, taken, onDone, onRename }: { title: string; taken: string[]; onDone: () => void; onRename: (next: string) => void }) => {
  const fieldId = useId();
  const [name, setName] = useState(title);
  const trimmed = name.trim();
  const isDuplicate = trimmed !== title && taken.includes(trimmed);
  const canSave = trimmed.length > 0 && !isDuplicate;
  const save = () => {
    if (!canSave) return;
    onDone();
    if (trimmed !== title) onRename(trimmed);
  };
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          id={fieldId}
          label="Section name"
          labelClassName="sr-only"
          containerClassName="max-w-xs"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') onDone();
          }}
          aria-invalid={isDuplicate}
          className="font-semibold"
        />
        <Button variant="ghost" size="sm" onClick={save} disabled={!canSave} className="size-9 px-0 pointer-coarse:size-11 text-success hover:bg-success/10 hover:text-success" aria-label="Save section name">
          <Check size={16} aria-hidden />
        </Button>
      </div>
      {isDuplicate && <span className="text-sm font-medium text-danger">You already have a section with that name.</span>}
    </div>
  );
};

export const QuestionSection = ({
  id, title, items, otherSectionNames, isActive, onSelect, onAddQuestion, renderRow, bare = false, settings = NO_SETTINGS, storeIds, actions,
}: QuestionSectionProps) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  const embedded = useEmbeddedBuilder();
  const [renaming, setRenaming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const keySig = items.map((d) => d.key).join('|');
  const itemKeys = useMemo(() => (keySig ? keySig.split('|') : []), [keySig]);

  const menuItems: DropdownAction[] = actions ? [
    { label: 'Copy section', icon: Copy, onClick: actions.duplicate },
    ...(actions.moveUp ? [{ label: 'Move up', icon: ChevronUp, onClick: actions.moveUp }] : []),
    ...(actions.moveDown ? [{ label: 'Move down', icon: ChevronDown, onClick: actions.moveDown }] : []),
    { label: 'Rename', icon: Pencil, onClick: () => setRenaming(true) },
    { label: 'Floor and owner', icon: Building2, onClick: () => setSettingsOpen(true) },
    { label: 'Delete section', icon: Trash2, onClick: actions.remove, variant: 'destructive', separatorBefore: true },
  ] : [];

  return (
    <section
      aria-label={title}
      data-section-name={title}
      className={cn('flex flex-col overflow-clip rounded-2xl border bg-surface transition-colors duration-150', embedded ? 'scroll-mt-4' : 'scroll-mt-40', isActive && !bare ? 'border-primary-500/50' : 'border-border/60')}
    >
      {!bare && (
        <header className="flex min-h-12 items-center justify-between gap-2 border-b border-border/60 bg-surface-hover/40 py-1.5 pl-3 pr-1.5 sm:pl-4 sm:pr-3">
          {renaming && actions ? (
            <RenameField title={title} taken={otherSectionNames} onDone={() => setRenaming(false)} onRename={actions.rename} />
          ) : (
            <button
              type="button"
              onClick={onSelect}
              aria-pressed={isActive}
              title="Add new questions to this section"
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-9"
            >
              <span className="line-clamp-2 t-card font-display font-bold leading-snug text-text">{title}</span>
              <span className="t-meta tabular-nums text-text-muted">{plural(items.length, 'question')}</span>
            </button>
          )}
          {actions && !renaming && (
            <div className="flex shrink-0 items-center gap-1 pointer-coarse:gap-2">
              <Dropdown
                align="end"
                title={`${title} section`}
                items={menuItems}
                trigger={
                  <button
                    type="button"
                    aria-label={`More options for ${title}`}
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 max-sm:size-11 pointer-coarse:size-11"
                  >
                    <MoreHorizontal size={16} aria-hidden />
                  </button>
                }
              />
            </div>
          )}
        </header>
      )}

      <SortableContext items={itemKeys} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col divide-y divide-border/60">{items.map(renderRow)}</div>
      </SortableContext>

      <div ref={setNodeRef} className={cn('flex flex-col transition-colors duration-150', items.length > 0 && 'border-t border-border/60', isOver && 'bg-primary-500/10')}>
        {items.length === 0 && (
          <p className="px-4 pt-5 text-center text-sm text-text-muted">{bare ? 'No questions yet. Add the first one.' : 'Nothing here yet. Add a question, or drag one in.'}</p>
        )}
        <button
          type="button"
          onClick={onAddQuestion}
          aria-label={bare ? 'Add a question' : `Add a question to ${title}`}
          className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-1.5 text-sm font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:bg-primary-500/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 dark:text-primary-300"
        >
          <Plus size={16} aria-hidden />
          Add question
        </button>
      </div>

      {settingsOpen && actions && (
        <SectionSettingsDialog open section={title} value={settings} storeIds={storeIds} onClose={() => setSettingsOpen(false)} onSave={actions.saveSettings} />
      )}
    </section>
  );
};
