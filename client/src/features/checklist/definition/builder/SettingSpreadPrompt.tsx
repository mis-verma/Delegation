import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { Button } from '../../../../components';
import { plural } from '../../checklistDisplay';
import type { SpreadPlan } from './questionSettings';
import { SettingChips } from './SettingChips';
import { SettingSpreadPicker } from './SettingSpreadPicker';
import type { SettingSpread } from './useSettingSpread';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface PromptCardProps {
  plan: SpreadPlan;
  onApply: (keys: ReadonlySet<string>) => void;
  onDismiss: () => void;
}

const PromptCard = ({ plan: { texts, targets }, onApply, onDismiss }: PromptCardProps) => {
  const [choosing, setChoosing] = useState(false);
  const onlyOne = targets.length === 1;

  const applyTo = (keys: ReadonlySet<string>) => {
    setChoosing(false);
    onApply(keys);
  };

  return (
    <section aria-label="Use this setting on other questions" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3 sm:p-4">
      <div className="flex items-start gap-2">
        <div role="status" className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="t-card font-display font-bold text-text">Use on other questions too?</p>
          <SettingChips texts={texts} />
          <p className="line-clamp-2 t-meta text-text-muted">
            {onlyOne ? `Only “${targets[0].draft.label.trim() || 'Untitled question'}” is different.` : `${plural(targets.length, 'other question')} are different.`}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onDismiss} aria-label="No, only this question" title="Only this question" className="-mr-1 -mt-1 size-8 shrink-0 rounded-full px-0 pointer-coarse:size-11">
          <X size={16} aria-hidden />
        </Button>
      </div>
      <div className="flex gap-2 [&>button]:flex-1">
        {!onlyOne && <Button variant="outline" size="sm" onClick={() => setChoosing(true)} className="h-9 pointer-coarse:h-11">Choose</Button>}
        <Button size="sm" onClick={() => applyTo(new Set(targets.map((target) => target.draft.key)))} className="h-9 tabular-nums pointer-coarse:h-11">
          {onlyOne ? 'Apply to it too' : `Apply to all ${targets.length}`}
        </Button>
      </div>
      <SettingSpreadPicker open={choosing} texts={texts} targets={targets} onClose={() => setChoosing(false)} onApply={applyTo} />
    </section>
  );
};

/** Sits above the footer after a setting changes, and slides away once it is answered. */
export const SettingSpreadPrompt = ({ spread: { plan, apply, dismiss } }: { spread: SettingSpread }) => {
  const still = useReducedMotion();
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full flex justify-end px-3 pb-3 sm:px-5">
      <AnimatePresence>
        {plan && (
          <motion.div
            initial={{ opacity: 0, y: still ? 0 : 12 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE } }}
            exit={{ opacity: 0, y: still ? 0 : 8, transition: { duration: 0.14, ease: 'easeOut' } }}
            className="pointer-events-auto w-full sm:max-w-sm"
          >
            <PromptCard plan={plan} onApply={apply} onDismiss={dismiss} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
