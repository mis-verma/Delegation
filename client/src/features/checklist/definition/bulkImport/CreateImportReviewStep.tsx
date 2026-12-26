import { useEffect, useRef } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { ImportNote, STEP_SCROLL } from '../../../../components/importDialog';
import { cn } from '@/lib/utils';
import { useCloseOnBack } from '../../../../lib/useCloseOnBack';
import { CreateImportEditor } from './CreateImportEditor';
import { CreateImportList } from './CreateImportList';
import type { EditableGroup } from './createImportModel';
import type { ReviewActions } from './reviewActions';

type Named = { id: string; name: string };

/** Opens over the list from the right and leaves the same way, like a page on a phone. */
const SLIDE = {
  initial: { x: '100%' },
  animate: { x: 0 },
  exit: { x: '100%' },
  transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
} as const;

interface ReviewStepProps {
  groups: EditableGroup[];
  warnings: string[];
  stores: readonly Named[];
  /** The checklist being edited, or null for just the list (phones). */
  activeKey: string | null;
  onOpen: (key: string | null) => void;
  wide: boolean;
  actions: ReviewActions;
}

/** One checklist fills the step. More of them show the list and one checklist side by side; below `lg` the checklist opens over the list, which keeps its place. */
export const CreateImportReviewStep = ({ groups, warnings, stores, activeKey, onOpen, wide, actions }: ReviewStepProps) => {
  const active = groups.find((g) => g.key === activeKey) ?? null;
  const single = groups.length === 1;
  const over = !!active && !wide && !single;
  useCloseOnBack(over, () => onOpen(null));

  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => { editor.current?.scrollTo({ top: 0 }); }, [activeKey]);

  const reduceMotion = useReducedMotion();
  const activeEditor = active && <CreateImportEditor group={active} stores={stores} actions={actions} />;

  return (
    <div className="relative flex min-h-0 flex-1 overflow-clip border-border lg:border-t">
      {!single && (
        <div inert={over} className={cn(STEP_SCROLL, 'lg:max-w-[22rem] lg:border-r lg:border-border lg:pt-4')}>
          <CreateImportList groups={groups} warnings={warnings} stores={stores} activeKey={activeKey} actions={actions} onOpen={onOpen} />
        </div>
      )}
      {active && !over && (
        <div ref={editor} className={cn(STEP_SCROLL, 'lg:pt-4')}>
          {single && warnings.length > 0 && <div className="flex flex-col gap-3 pb-4">{warnings.map((w) => <ImportNote key={w}>{w}</ImportNote>)}</div>}
          <div key={active.key} className="view-enter">{activeEditor}</div>
        </div>
      )}
      <AnimatePresence>
        {over && (
          <m.div key={active.key} {...(reduceMotion ? {} : SLIDE)} className={cn(STEP_SCROLL, 'absolute inset-0 bg-surface')}>
            {activeEditor}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};
