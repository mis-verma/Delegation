import { useState, type Dispatch, type FocusEvent, type SetStateAction } from 'react';
import type { ChecklistTemplate } from '../../../../api/checklistTemplates';
import { ImportFromTemplateField } from '../form/ImportFromTemplateField';
import type { ItemDraft } from '../itemDraft';
import { AddQuestionModal } from './AddQuestionModal';
import { BuilderItemsList } from './BuilderItemsList';
import { BuilderQuestionsAside } from './BuilderQuestionsAside';
import { ChecklistPreviewSheet } from './ChecklistPhonePreview';
import { cn } from '@/lib/utils';
import { FLAT_ON_PHONE } from './BuilderSection';
import { QUESTION_TYPES, type QuestionTypeEntry } from './questionTypes';

interface BuilderQuestionsStepProps {
  name: string;
  templates: ChecklistTemplate[] | undefined;
  onImportTemplate: (templateId: string) => void;
  itemDrafts: ItemDraft[];
  setItemDrafts: Dispatch<SetStateAction<ItemDraft[]>>;
  onAddItem: (patch: Partial<ItemDraft>) => boolean;
  onUpdateDraft: (key: string, patch: Partial<ItemDraft>) => void;
  onRemoveItem: (key: string) => void;
  sections: string[];
  setSections: Dispatch<SetStateAction<string[]>>;
  activeSection: string | null;
  setActiveSection: Dispatch<SetStateAction<string | null>>;
  storeIds: string[];
  validPersonIds: ReadonlySet<string> | null;
}

export const BuilderQuestionsStep = ({
  name, templates, onImportTemplate,
  itemDrafts, setItemDrafts, onAddItem, onUpdateDraft, onRemoveItem,
  sections, setSections, activeSection, setActiveSection, storeIds, validPersonIds,
}: BuilderQuestionsStepProps) => {
  const [adding, setAdding] = useState<QuestionTypeEntry | null>(null);
  const [previewingAll, setPreviewingAll] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const addTo = (section: string | null) => {
    setActiveSection(section);
    setAdding(QUESTION_TYPES[0]);
  };
  const trackFocus = (e: FocusEvent<HTMLElement>) => {
    const key = e.target.closest<HTMLElement>('[data-question-key]')?.dataset.questionKey;
    if (key) setFocusedKey(key);
  };

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-4 @3xl/step:grid-cols-[minmax(0,1fr)_16rem] @5xl/step:grid-cols-[minmax(0,1fr)_18rem]">
        <div className={cn('flex min-w-0 flex-col gap-4', FLAT_ON_PHONE)} onFocusCapture={trackFocus}>
          <ImportFromTemplateField templates={templates} onImport={onImportTemplate} />
          <BuilderItemsList
            itemDrafts={itemDrafts}
            setItemDrafts={setItemDrafts}
            onUpdateDraft={onUpdateDraft}
            onRemoveItem={onRemoveItem}
            sections={sections}
            setSections={setSections}
            activeSection={activeSection}
            setActiveSection={setActiveSection}
            storeIds={storeIds}
            validPersonIds={validPersonIds}
            onAddQuestion={addTo}
            onPreviewAll={() => setPreviewingAll(true)}
          />
        </div>
        <BuilderQuestionsAside onPick={setAdding} name={name} itemDrafts={itemDrafts} activeKey={focusedKey} />
      </div>

      {adding && (
        <AddQuestionModal
          entry={adding}
          section={activeSection}
          storeIds={storeIds}
          onClose={() => setAdding(null)}
          onConfirm={(patch) => { if (onAddItem(patch)) setAdding(null); }}
        />
      )}
      {previewingAll && <ChecklistPreviewSheet open onClose={() => setPreviewingAll(false)} name={name} itemDrafts={itemDrafts} />}
    </>
  );
};
