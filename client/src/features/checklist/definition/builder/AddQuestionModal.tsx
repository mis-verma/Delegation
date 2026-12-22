import { useState, type FormEvent } from 'react';
import { ListPlus, Plus } from 'lucide-react';
import { Modal, Button, Input, AddChip } from '../../../../components';
import { useConfirm } from '@/components/confirmDialog';
import { ItemTypeConfigFields } from './ItemTypeConfigFields';
import { draftProblem } from '../../questionTypes/model';
import { QuestionTypeMenu } from './QuestionTypeMenu';
import { PhoneFrame, QuestionPreviewCard } from './QuestionPhonePreview';
import { questionTypeOf, type QuestionTypeEntry } from './questionTypes';
import { emptyItemDraft, patchForEntry, type ItemDraft } from '../itemDraft';

const SUGGESTIONS: Partial<Record<string, string[]>> = {
  YES_NO: ['Is the store clean and tidy?', 'Are all showcases locked?', 'Is the cash drawer counted?'],
  PASS_FAIL: ['Is the alarm system working?', 'Are the fire exits clear?', 'Is the CCTV recording?'],
  CHECKBOX: ['Lights switched on', 'Showcase display arranged', 'Price tags checked'],
  PHOTO: ['Photo of the main showcase', 'Photo of the store entrance', 'Photo of the locked safe'],
  TEXT_BOX: ['Any issue to report today?', 'Notes for the next shift'],
  NUMBER_ENTRY: ['Fridge temperature', 'Opening gold rate noted'],
  RATING: ['How clean is the store?', 'How was customer footfall?'],
};

interface AddQuestionModalProps {
  entry: QuestionTypeEntry;
  section: string | null;
  storeIds?: string[];
  onClose: () => void;
  onConfirm: (patch: Partial<ItemDraft>) => void;
}

export const AddQuestionModal = ({
  entry,
  section,
  storeIds,
  onClose,
  onConfirm,
}: AddQuestionModalProps) => {
  const [draft, setDraft] = useState<ItemDraft>(() => ({
    ...emptyItemDraft(),
    ...entry.patch,
    label: '',
  }));

  const type = questionTypeOf(draft);
  const ideas = SUGGESTIONS[type.id] ?? [];
  const patchDraft = (patch: Partial<ItemDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  const hasLabel = Boolean(draft.label.trim());
  const problem = draftProblem(draft, { storePersonIds: null });
  const canConfirm = hasLabel && problem === null;

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canConfirm) return;
    onConfirm(draft);
  };

  const confirm = useConfirm();
  const handleClose = async () => {
    if (hasLabel) {
      const ok = await confirm({
        title: 'Discard this question?',
        description: 'What you\'ve entered here hasn\'t been added to the checklist yet.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        variant: 'danger',
      });
      if (!ok) return;
    }
    onClose();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="New question"
      description={section ? `Goes into ${section}.` : 'Added to the end of the list.'}
      icon={<ListPlus size={18} strokeWidth={2.25} />}
      size="2xl"
      draggable
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
          <Button type="button" variant="outline" onClick={handleClose}>Cancel</Button>
          <Button type="button" onClick={() => handleSubmit()} disabled={!canConfirm}>
            <Plus size={16} aria-hidden />
            Add question
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="@container">
        <div className="grid grid-cols-1 gap-6 @2xl:grid-cols-[minmax(0,1fr)_17rem] @2xl:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Input
                id="quick-add-label"
                autoFocus
                type="text"
                label={<>Question <span className="text-danger">*</span></>}
                value={draft.label}
                onChange={(e) => patchDraft({ label: e.target.value })}
                placeholder="e.g. Is the cash drawer counted and locked?"
                className="h-12 rounded-xl px-3 t-card font-display font-semibold placeholder:font-normal"
              />
              {!hasLabel && ideas.length > 0 && (
                <div role="group" aria-label="Question ideas" className="flex flex-wrap gap-2 max-sm:[&>*:nth-child(n+3)]:hidden">
                  {ideas.map((idea) => (
                    <AddChip key={idea} onClick={() => patchDraft({ label: idea })}>{idea}</AddChip>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="t-label">How staff answer</span>
              <QuestionTypeMenu variant="field" draft={draft} onPick={(next) => patchDraft(patchForEntry(draft, next))} />
            </div>

            <section aria-label="Settings" className="rounded-xl border border-border/60 px-3 sm:px-4">
              <ItemTypeConfigFields draft={draft} onChange={patchDraft} storeIds={storeIds} />
            </section>

            {hasLabel && problem && (
              <p role="alert" className="t-meta font-medium text-danger">{problem}</p>
            )}
          </div>

          <aside aria-label="How staff see it" className="sticky top-0 hidden min-w-0 flex-col gap-2 @2xl:flex">
            <span className="t-label">How staff see it</span>
            <PhoneFrame>
              <QuestionPreviewCard draft={draft} />
            </PhoneFrame>
          </aside>
        </div>
      </form>
    </Modal>
  );
};
