import { describe, expect, it } from 'vitest';
import type { ChecklistTemplate, ChecklistTemplateItem } from '../../../api/checklistTemplates';
import { copyDrafts, toDraft, toNewItems, toSavedItems } from './templateDraft';

const step = (id: string, extra: Partial<ChecklistTemplateItem> = {}): ChecklistTemplateItem => ({
  id, label: `Step ${id}`, order: 0, requiredImageCount: 0, maxImageCount: null, requiresLivePhoto: false, defaultAssigneeId: null, templateId: 't', ...extra,
});
const template: ChecklistTemplate = {
  id: 't', name: 'Opening', appliesTo: 'TASK', departmentId: 'd', createdBy: 'u',
  items: [step('a', { requiredImageCount: 1, maxImageCount: 3, requiresLivePhoto: true, defaultAssigneeId: 'p' }), step('b')],
};
const [first, second] = template.items.map(toDraft);

describe('toSavedItems', () => {
  it('gives back the same steps when nothing changed', () => {
    const { items, removedItemIds } = toSavedItems([first, second], template);
    expect(items[0]).toEqual({ id: 'a', label: 'Step a', requiredImageCount: 1, maxImageCount: 3, requiresLivePhoto: true, defaultAssigneeId: 'p' });
    expect(items[1]).toMatchObject({ id: 'b', maxImageCount: null, defaultAssigneeId: null });
    expect(removedItemIds).toEqual([]);
  });

  it('keeps the new order, sends new steps without an id, skips blank ones and names the removed ones', () => {
    const added = { ...second, id: 'temp', label: '  Lights ' };
    const { items, removedItemIds } = toSavedItems([second, added, { ...added, id: 'blank', label: ' ' }], template);
    expect(items.map(({ id, label }) => [id, label])).toEqual([['b', 'Step b'], [undefined, 'Lights']]);
    expect(removedItemIds).toEqual(['a']);
  });
});

describe('a copy', () => {
  it('has the same steps under new ids', () => {
    const drafts = copyDrafts(template.items);
    expect(drafts.some((d) => d.id === 'a' || d.id === 'b')).toBe(false);
    expect(toNewItems(drafts)).toEqual([
      { label: 'Step a', order: 0, requiredImageCount: 1, maxImageCount: 3, requiresLivePhoto: true, defaultAssigneeId: 'p' },
      { label: 'Step b', order: 1, requiredImageCount: 0, maxImageCount: undefined, requiresLivePhoto: false, defaultAssigneeId: undefined },
    ]);
  });
});
