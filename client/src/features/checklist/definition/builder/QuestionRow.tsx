import { memo, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertCircle, ChevronDown, Copy, Flag, GripVertical, MoreHorizontal, Smartphone, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Collapse, Dropdown } from '../../../../components';
import { draftProblem } from '../../questionTypes/model';
import { patchForEntry, type ItemDraft } from '../itemDraft';
import { ItemTypeConfigFields } from './ItemTypeConfigFields';
import { QuestionPhonePreview } from './QuestionPhonePreview';
import { QuestionTypeMenu } from './QuestionTypeMenu';
import { useAuditBuilder } from './embeddedBuilder';
import { questionFacts, withoutReasons } from './questionSettings';
import { GROUP_TILE, questionTypeOf } from './questionTypes';
import { questionFieldId, questionToggleId } from './reveal';

const ICON_BUTTON =
  'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:h-9 sm:w-9 pointer-coarse:h-11 pointer-coarse:w-11';

interface QuestionRowProps {
  draft: ItemDraft;
  index: number;
  onChange: (key: string, patch: Partial<ItemDraft>) => void;
  onRemove: (key: string) => void;
  onDuplicate: (key: string) => void;
  storeIds?: string[];
  validPersonIds?: ReadonlySet<string> | null;
  open: boolean;
  onToggleOpen: (key: string) => void;
  className?: string;
}

const QuestionFacts = ({ draft, index }: { draft: ItemDraft; index: number }) => {
  const type = questionTypeOf(draft);
  const Icon = type.icon;
  const audit = useAuditBuilder();
  const facts = questionFacts(audit ? withoutReasons(draft) : draft);
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 t-meta text-text-muted">
      <span className="font-semibold tabular-nums sm:hidden">{index + 1}.</span>
      <span className="inline-flex items-center gap-1.5 font-semibold text-text-secondary">
        <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full', GROUP_TILE[type.group])} aria-hidden="true"><Icon size={12} /></span>
        {type.label}
      </span>
      {draft.isCritical && (
        <span className="inline-flex items-center gap-1.5 font-semibold text-text-secondary">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-alert text-white" aria-hidden="true"><Flag size={12} /></span>
          Critical
        </span>
      )}
      {/* Left off on a phone: opening the question shows them. Each fact stays whole, so a long list breaks between facts and not inside one. */}
      {facts.length > 0 && (
        <span className="hidden flex-wrap gap-x-1 @lg/step:flex">
          {facts.map((fact, i) => <span key={fact}>{fact}{i < facts.length - 1 && ','}</span>)}
        </span>
      )}
    </span>
  );
};

const QuestionRowImpl = ({ draft, index, onChange, onRemove, onDuplicate, storeIds, validPersonIds, open, onToggleOpen, className }: QuestionRowProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: draft.key });
  const [previewing, setPreviewing] = useState(false);
  const patch = (next: Partial<ItemDraft>) => onChange(draft.key, next);
  const label = draft.label.trim();
  const problem = label ? draftProblem(draft, { storePersonIds: validPersonIds ?? null }) : 'Type the question. A blank one isn’t saved.';
  const number = index + 1;
  const bodyId = `item-body-${draft.key}`;
  const problemId = `item-problem-${draft.key}`;
  const toggleProps = {
    type: 'button',
    onClick: () => onToggleOpen(draft.key),
    'aria-expanded': open,
    'aria-controls': bodyId,
    'aria-label': `${open ? 'Close' : 'Open'} question ${number}${open ? '' : `: ${label || 'Untitled question'}`}`,
  } as const;

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      aria-label={`Question ${number}`}
      data-question-key={draft.key}
      className={cn('flex flex-col bg-surface', open && 'bg-surface-hover/30', isDragging && 'relative z-10 opacity-70 ring-2 ring-primary-500/30', className)}
    >
      <div className="flex items-start gap-1 px-1 py-2 sm:gap-2 sm:px-3">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className={cn(ICON_BUTTON, 'cursor-grab touch-none active:cursor-grabbing sm:w-6')}
          aria-label={`Drag question ${number} to reorder`}
        >
          <GripVertical size={16} aria-hidden />
        </button>
        <span className="hidden h-9 w-6 shrink-0 items-center justify-center t-meta font-bold tabular-nums text-text-muted sm:flex pointer-coarse:h-11" aria-hidden="true">{number}</span>

        <div className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1 sm:min-h-9">
          {open ? (
            <>
              <label htmlFor={questionFieldId(draft.key)} className="sr-only">Question {number}</label>
              <textarea
                id={questionFieldId(draft.key)}
                rows={1}
                value={draft.label}
                onChange={(e) => patch({ label: e.target.value })}
                placeholder="Type the question staff will see"
                aria-invalid={!label}
                aria-describedby={problem ? problemId : undefined}
                className="field-box field-sizing-content h-auto resize-none font-semibold leading-snug placeholder:font-normal"
              />
            </>
          ) : (
            <button
              {...toggleProps}
              id={questionToggleId(draft.key)}
              className="flex w-full cursor-pointer flex-col gap-0.5 rounded-lg py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
            >
              <span className={cn('line-clamp-3 t-card font-display font-semibold leading-snug', label ? 'text-text' : 'italic text-text-light')}>{label || 'Untitled question'}</span>
              <QuestionFacts draft={draft} index={index} />
            </button>
          )}
          {problem && (
            <p id={problemId} role={open ? 'alert' : undefined} className="flex items-start gap-1.5 text-sm font-medium text-danger">
              <span className="flex h-lh shrink-0 items-center"><AlertCircle size={16} aria-hidden /></span>
              {problem}
            </p>
          )}
        </div>

        <button {...toggleProps} className={cn(ICON_BUTTON, !open && 'max-sm:hidden')}>
          <ChevronDown size={16} aria-hidden className={cn('transition-transform duration-200 ease-out motion-reduce:transition-none', open && 'rotate-180')} />
        </button>
        {!open && (
          <Dropdown
            align="end"
            title={`Question ${number}`}
            items={[
              { label: 'Preview on a phone', icon: Smartphone, onClick: () => setPreviewing(true) },
              { label: 'Duplicate', icon: Copy, onClick: () => onDuplicate(draft.key) },
              { label: 'Remove', icon: Trash2, onClick: () => onRemove(draft.key), variant: 'destructive', separatorBefore: true },
            ]}
            trigger={
              <button type="button" aria-label={`More options for question ${number}`} className={ICON_BUTTON}>
                <MoreHorizontal size={16} aria-hidden />
              </button>
            }
          />
        )}
      </div>

      <Collapse open={open} id={bodyId}>
        <div className="flex flex-col gap-2 px-3 pb-3 sm:pl-[4.75rem] sm:pr-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <QuestionTypeMenu draft={draft} onPick={(entry) => patch(patchForEntry(draft, entry))} />
            <div className="flex items-center gap-1 pointer-coarse:gap-2">
              <button type="button" onClick={() => setPreviewing(true)} aria-label="Preview this question on a phone" title="Preview on a phone" className={cn(ICON_BUTTON, 'max-sm:hidden')}><Smartphone size={16} aria-hidden /></button>
              <button type="button" onClick={() => onDuplicate(draft.key)} aria-label="Duplicate question" title="Duplicate question" className={ICON_BUTTON}><Copy size={16} aria-hidden /></button>
              <button type="button" onClick={() => onRemove(draft.key)} aria-label="Remove question" title="Remove question" className={cn(ICON_BUTTON, 'hover:bg-danger/10 hover:text-danger')}><Trash2 size={16} aria-hidden /></button>
            </div>
          </div>
          <ItemTypeConfigFields draft={draft} onChange={patch} storeIds={storeIds} validPersonIds={validPersonIds} />
          <Button variant="outline" size="sm" onClick={() => onToggleOpen(draft.key)} className="self-end">Done</Button>
        </div>
      </Collapse>
      {previewing && <QuestionPhonePreview draft={draft} open onClose={() => setPreviewing(false)} />}
    </article>
  );
};

export const QuestionRow = memo(QuestionRowImpl);
