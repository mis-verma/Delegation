import { memo, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertCircle, ChevronDown, Copy, GripVertical, MoreHorizontal, Smartphone, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Collapse, Dropdown } from '../../../../components';
import { draftProblem } from '../../questionTypes/model';
import { patchForEntry, type ItemDraft } from '../itemDraft';
import { ItemTypeConfigFields } from './ItemTypeConfigFields';
import { QuestionPhonePreview } from './QuestionPhonePreview';
import { QuestionTypeMenu } from './QuestionTypeMenu';
import { questionFacts } from './questionSettings';
import { questionTypeOf } from './questionTypes';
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

/** Each setting as its own small tag, so a long list wraps between facts instead of mid-phrase. */
const FACT = 'inline-flex items-center rounded-md bg-surface-hover/80 px-1.5 py-0.5 t-meta leading-tight text-text-muted';

const QuestionFacts = ({ draft, index }: { draft: ItemDraft; index: number }) => (
  <span className="flex flex-wrap items-center gap-1">
    <span className="t-meta font-semibold tabular-nums text-text-muted sm:hidden">{index + 1}.</span>
    {draft.isCritical && <span className={cn(FACT, 'bg-danger/10 font-semibold text-danger')}>Critical</span>}
    {[questionTypeOf(draft).label, ...questionFacts(draft)].map((fact) => <span key={fact} className={FACT}>{fact}</span>)}
  </span>
);

const QuestionRowImpl = ({ draft, index, onChange, onRemove, onDuplicate, storeIds, validPersonIds, open, onToggleOpen, className }: QuestionRowProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: draft.key });
  const [previewing, setPreviewing] = useState(false);
  const patch = (next: Partial<ItemDraft>) => onChange(draft.key, next);
  const label = draft.label.trim();
  const problem = label ? draftProblem(draft, { storePersonIds: validPersonIds ?? null }) : 'Type the question staff will see. Without one it won’t be saved.';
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
                className="field-sizing-content w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 t-card font-display font-semibold leading-snug text-text outline-none transition-colors duration-150 placeholder:font-medium placeholder:text-text-light hover:border-border-hover focus:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500/30"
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
            <p id={problemId} role={open ? 'alert' : undefined} className="flex items-start gap-1.5 t-meta font-medium text-danger">
              <span className="flex h-lh shrink-0 items-center"><AlertCircle size={14} aria-hidden /></span>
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
              <button type="button" onClick={() => setPreviewing(true)} aria-label="Preview this question on a phone" title="Preview on a phone" className={ICON_BUTTON}><Smartphone size={16} aria-hidden /></button>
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
