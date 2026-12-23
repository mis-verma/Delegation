import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { plural } from '../../checklistDisplay';
import type { ItemDraft } from '../itemDraft';
import { patchDrafts, planSpread, touchesSetting, undoPatch, type SpreadPlan } from './questionSettings';

export interface SettingSpread {
  plan: SpreadPlan | null;
  track: (key: string, patch: Partial<ItemDraft>) => void;
  apply: (keys: ReadonlySet<string>) => void;
  dismiss: () => void;
}

export const useSettingSpread = (itemDrafts: ItemDraft[], setItemDrafts: Dispatch<SetStateAction<ItemDraft[]>>): SettingSpread => {
  const [origin, setOrigin] = useState<ItemDraft | null>(null);
  const draftsRef = useRef(itemDrafts);
  useEffect(() => {
    draftsRef.current = itemDrafts;
  });

  const plan = useMemo(() => (origin ? planSpread(origin, itemDrafts) : null), [origin, itemDrafts]);
  const dismiss = useCallback(() => setOrigin(null), []);

  const track = useCallback((key: string, patch: Partial<ItemDraft>) => {
    if ('itemType' in patch) {
      setOrigin((prev) => (prev?.key === key ? null : prev));
      return;
    }
    if (!touchesSetting(patch)) return;
    const before = draftsRef.current.find((draft) => draft.key === key) ?? null;
    setOrigin((prev) => (prev?.key === key ? prev : before));
  }, []);

  const apply = (keys: ReadonlySet<string>) => {
    const picked = plan?.targets.filter((target) => keys.has(target.draft.key)) ?? [];
    if (picked.length === 0) return;
    setItemDrafts((drafts) => patchDrafts(drafts, new Map(picked.map((target) => [target.draft.key, target.patch]))));
    setOrigin(null);
    toast.success(`Changed ${plural(picked.length, 'question')}`, {
      description: 'Save the checklist to keep it.',
      duration: 6000,
      action: {
        label: 'Undo',
        onClick: () => setItemDrafts((drafts) => patchDrafts(drafts, new Map(picked.map((target) => [target.draft.key, undoPatch(target)])))),
      },
    });
  };

  return { plan, track, apply, dismiss };
};
