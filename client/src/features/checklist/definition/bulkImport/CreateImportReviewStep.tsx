import { useEffect, useRef } from 'react';
import { ImportNote } from '../../../../components/importDialog';
import { cn } from '@/lib/utils';
import { useCloseOnBack } from '../../../../lib/useCloseOnBack';
import { CreateImportEditor } from './CreateImportEditor';
import { CreateImportList } from './CreateImportList';
import { STEP_SCROLL } from './sheetSteps';
import type { EditableGroup } from './createImportModel';
import type { ReviewActions } from './reviewActions';

type Named = { id: string; name: string };

interface ReviewStepProps {
  groups: EditableGroup[];
  warnings: string[];
  stores: readonly Named[];
  people: readonly Named[];
  /** The checklist being edited, or null for just the list (phones). */
  activeKey: string | null;
  onOpen: (key: string | null) => void;
  wide: boolean;
  actions: ReviewActions;
}

/** One checklist fills the step. More of them show the list and one checklist side by side; below `lg` the checklist opens over the list, which keeps its place. */
export const CreateImportReviewStep = ({ groups, warnings, stores, people, activeKey, onOpen, wide, actions }: ReviewStepProps) => {
  const active = groups.find((g) => g.key === activeKey) ?? null;
  const single = groups.length === 1;
  const over = !!active && !wide && !single;
  useCloseOnBack(over, () => onOpen(null));

  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => { editor.current?.scrollTo({ top: 0 }); }, [activeKey]);

  return (
    <div className="relative flex min-h-0 flex-1 border-border lg:border-t">
      {!single && (
        <div className={cn(STEP_SCROLL, 'lg:max-w-[22rem] lg:border-r lg:border-border lg:pt-4', over && 'invisible')}>
          <CreateImportList groups={groups} warnings={warnings} stores={stores} activeKey={activeKey} actions={actions} onOpen={onOpen} />
        </div>
      )}
      {active && (
        <div ref={editor} className={cn(STEP_SCROLL, 'lg:pt-4', over && 'absolute inset-0 bg-surface duration-200 animate-in fade-in slide-in-from-right-6')}>
          {single && warnings.length > 0 && <div className="flex flex-col gap-3 pb-4">{warnings.map((w) => <ImportNote key={w}>{w}</ImportNote>)}</div>}
          <CreateImportEditor key={active.key} group={active} stores={stores} people={people} actions={actions} />
        </div>
      )}
    </div>
  );
};
