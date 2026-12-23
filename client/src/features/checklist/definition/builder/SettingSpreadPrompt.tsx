import { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../../../components';
import { SettingSpreadPicker } from './SettingSpreadPicker';
import type { SettingSpread } from './useSettingSpread';

export const SettingSpreadPrompt = ({ spread }: { spread: SettingSpread }) => {
  const [choosing, setChoosing] = useState(false);
  const { plan, apply, dismiss } = spread;
  if (!plan) return null;
  const { texts, targets } = plan;

  const applyTo = (keys: ReadonlySet<string>) => {
    setChoosing(false);
    apply(keys);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full flex justify-end px-3 pb-3 sm:px-5">
      <section
        aria-label="Use this setting on other questions"
        className="pointer-events-auto view-enter flex w-full flex-col gap-3 rounded-2xl border border-border bg-surface p-3 shadow-lg sm:max-w-sm sm:p-4"
      >
        <div className="flex items-start gap-2">
          <div role="status" className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="t-card font-display font-bold text-text">Same change for other questions in this checklist?</p>
            <p className="line-clamp-2 t-meta text-text-secondary">{texts.join(' · ')}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={dismiss} aria-label="Only this question" title="Only this question" className="size-8 shrink-0 rounded-full px-0 pointer-coarse:size-11">
            <X size={16} aria-hidden />
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={() => setChoosing(true)} className="h-9 pointer-coarse:h-11">Choose questions</Button>
          <Button size="sm" onClick={() => applyTo(new Set(targets.map((target) => target.draft.key)))} className="h-9 tabular-nums pointer-coarse:h-11">
            {targets.length === 1 ? 'Change 1 other' : `Change all ${targets.length}`}
          </Button>
        </div>
      </section>
      {choosing && <SettingSpreadPicker plan={plan} onClose={() => setChoosing(false)} onApply={applyTo} />}
    </div>
  );
};
