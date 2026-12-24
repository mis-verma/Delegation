import type { ChecklistItemDraft } from '../../../components';
import type { ChecklistTemplate, ChecklistTemplateItem, CreateChecklistTemplateItemPayload, SavedChecklistTemplateItem } from '../../../api/checklistTemplates';

export const toDraft = (item: ChecklistTemplateItem): ChecklistItemDraft => ({
  id: item.id,
  label: item.label,
  assigneeId: item.defaultAssigneeId ?? '',
  dueAt: '',
  requiredImageCount: String(item.requiredImageCount),
  maxImageCount: item.maxImageCount === null ? '' : String(item.maxImageCount),
  requiresLivePhoto: item.requiresLivePhoto,
});

/** The steps as new ones, for a copy. */
export const copyDrafts = (items: readonly ChecklistTemplateItem[]): ChecklistItemDraft[] =>
  items.map((item) => ({ ...toDraft(item), id: crypto.randomUUID() }));

const isWritten = (draft: ChecklistItemDraft) => draft.label.trim() !== '';

const toSaved = (draft: ChecklistItemDraft): Omit<SavedChecklistTemplateItem, 'id'> => ({
  label: draft.label.trim(),
  requiredImageCount: Number(draft.requiredImageCount) || 0,
  maxImageCount: draft.maxImageCount ? Number(draft.maxImageCount) : null,
  requiresLivePhoto: draft.requiresLivePhoto,
  defaultAssigneeId: draft.assigneeId || null,
});

/** Steps left blank are skipped. */
export const toNewItems = (drafts: readonly ChecklistItemDraft[]): CreateChecklistTemplateItemPayload[] =>
  drafts.filter(isWritten).map((draft, order) => {
    const { maxImageCount, defaultAssigneeId, ...step } = toSaved(draft);
    return { ...step, order, maxImageCount: maxImageCount ?? undefined, defaultAssigneeId: defaultAssigneeId ?? undefined };
  });

export const toSavedItems = (drafts: readonly ChecklistItemDraft[], template: ChecklistTemplate): { items: SavedChecklistTemplateItem[]; removedItemIds: string[] } => {
  const saved = new Set(template.items.map((item) => item.id));
  const kept = new Set(drafts.map((draft) => draft.id));
  return {
    items: drafts.filter(isWritten).map((draft) => ({ ...(saved.has(draft.id) ? { id: draft.id } : {}), ...toSaved(draft) })),
    removedItemIds: template.items.filter((item) => !kept.has(item.id)).map((item) => item.id),
  };
};
