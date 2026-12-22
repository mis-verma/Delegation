import { useState, type ReactNode } from 'react';
import { Button, Modal } from '../../../../components';
import { cn } from '@/lib/utils';
import { plural } from '../../checklistDisplay';
import { questionTypeOf } from './questionTypes';
import { questionFacts, type SpreadPlan, type SpreadTarget } from './questionSettings';

interface SettingSpreadPickerProps {
  plan: SpreadPlan;
  onClose: () => void;
  onApply: (keys: ReadonlySet<string>) => void;
}

const keyOf = (target: SpreadTarget) => target.draft.key;

const sectionOf = (target: SpreadTarget) => target.draft.section ?? '';

const groupTargets = (targets: readonly SpreadTarget[]) =>
  [...new Set(targets.map(sectionOf))].map((section) => {
    const items = targets.filter((target) => sectionOf(target) === section);
    return { section, items, keys: items.map(keyOf) };
  });

const TickRow = ({ checked, mixed = false, onChange, className, children }: {
  checked: boolean; mixed?: boolean; onChange: () => void; className?: string; children: ReactNode;
}) => (
  <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 transition-colors duration-150 hover:bg-surface-hover/60 has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-primary-500/40', className)}>
    <input
      type="checkbox"
      checked={checked}
      ref={(node) => { if (node) node.indeterminate = mixed; }}
      onChange={onChange}
      className="size-4 shrink-0 cursor-pointer accent-primary-600 outline-none"
    />
    {children}
  </label>
);

export const SettingSpreadPicker = ({ plan, onClose, onApply }: SettingSpreadPickerProps) => {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const allKeys = plan.targets.map(keyOf);
  const groups = groupTargets(plan.targets);
  const hasSections = groups.some((group) => group.section);

  const countIn = (keys: readonly string[]) => keys.filter((key) => picked.has(key)).length;
  const toggle = (keys: readonly string[]) => {
    const next = new Set(picked);
    const change = countIn(keys) === keys.length ? (key: string) => next.delete(key) : (key: string) => next.add(key);
    keys.forEach(change);
    setPicked(next);
  };
  const tickState = (keys: readonly string[]) => {
    const count = countIn(keys);
    return { checked: count === keys.length, mixed: count > 0 && count < keys.length, onChange: () => toggle(keys) };
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Choose questions"
      description={plan.texts.join(' · ')}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onApply(picked)} disabled={picked.size === 0} className="tabular-nums">
            {picked.size === 0 ? 'Change questions' : `Change ${plural(picked.size, 'question')}`}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="t-meta text-text-muted">Only questions that can use this setting are listed.</p>
        <div className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
          <TickRow {...tickState(allKeys)} className="bg-surface-hover/50">
            <span className="flex-1 t-card font-display font-bold text-text">Select all</span>
            <span className="t-meta tabular-nums text-text-muted">{picked.size} of {allKeys.length}</span>
          </TickRow>
          {groups.map(({ section, items, keys }) => (
            <div key={section} role="group" aria-label={section || 'No section'} className="flex flex-col">
              {hasSections && (
                <TickRow {...tickState(keys)}>
                  <span className="min-w-0 flex-1 t-meta font-display font-bold text-text-secondary">{section || 'No section'}</span>
                </TickRow>
              )}
              {items.map(({ draft }) => (
                <TickRow key={draft.key} {...tickState([draft.key])} className={cn(hasSections && 'pl-8')}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-medium leading-snug text-text">{draft.label.trim() || 'Untitled question'}</span>
                    <span className="t-meta text-text-muted">{[questionTypeOf(draft).label, ...questionFacts(draft)].join(' · ')}</span>
                  </span>
                </TickRow>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};
