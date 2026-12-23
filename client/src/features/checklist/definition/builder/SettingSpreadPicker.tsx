import { useMemo, useState } from 'react';
import { Button, Modal } from '../../../../components';
import { cn } from '@/lib/utils';
import { plural } from '../../checklistDisplay';
import { questionTypeOf } from './questionTypes';
import { SettingChips } from './SettingChips';
import { TickRow } from './TickRow';
import type { SpreadTarget } from './questionSettings';

interface PickListProps {
  texts: readonly string[];
  targets: readonly SpreadTarget[];
  picked: ReadonlySet<string>;
  onPick: (keys: ReadonlySet<string>) => void;
}

interface SettingSpreadPickerProps extends Pick<PickListProps, 'texts' | 'targets'> {
  open: boolean;
  onClose: () => void;
  onApply: (keys: ReadonlySet<string>) => void;
}

const NONE: ReadonlySet<string> = new Set();

const keyOf = (target: SpreadTarget) => target.draft.key;

const sectionOf = (target: SpreadTarget) => target.draft.section ?? '';

const groupTargets = (targets: readonly SpreadTarget[]) =>
  [...new Set(targets.map(sectionOf))].map((section) => {
    const items = targets.filter((target) => sectionOf(target) === section);
    return { section, items, keys: items.map(keyOf) };
  });

const PickList = ({ texts, targets, picked, onPick }: PickListProps) => {
  const groups = useMemo(() => groupTargets(targets), [targets]);
  const allKeys = useMemo(() => targets.map(keyOf), [targets]);
  const hasSections = groups.some((group) => group.section);

  const countIn = (keys: readonly string[]) => keys.filter((key) => picked.has(key)).length;
  const toggle = (keys: readonly string[]) => {
    const next = new Set(picked);
    const change = countIn(keys) === keys.length ? (key: string) => next.delete(key) : (key: string) => next.add(key);
    keys.forEach(change);
    onPick(next);
  };
  const tickState = (keys: readonly string[]) => {
    const count = countIn(keys);
    return { checked: count === keys.length, mixed: count > 0 && count < keys.length, onChange: () => toggle(keys) };
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="t-meta text-text-muted">They will change to</span>
        <SettingChips texts={texts} />
      </div>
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
                <span className="t-meta tabular-nums text-text-muted">{countIn(keys)} of {keys.length}</span>
              </TickRow>
            )}
            {items.map(({ draft, now }) => (
              <TickRow key={draft.key} {...tickState([draft.key])} className={cn('[contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]', hasSections && 'pl-8')}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-medium leading-snug text-text">{draft.label.trim() || 'Untitled question'}</span>
                  <span className="line-clamp-2 t-meta text-text-muted">
                    {questionTypeOf(draft).label}
                    {now.length > 0 && <> · <span className="font-semibold text-text-secondary">Now</span> {now.join(', ')}</>}
                  </span>
                </span>
              </TickRow>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export const SettingSpreadPicker = ({ open, texts, targets, onClose, onApply }: SettingSpreadPickerProps) => {
  const [picked, setPicked] = useState(NONE);
  const close = () => {
    setPicked(NONE);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Choose questions"
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={() => onApply(picked)} disabled={picked.size === 0} className="tabular-nums">
            {picked.size === 0 ? 'Apply' : `Apply to ${plural(picked.size, 'question')}`}
          </Button>
        </>
      }
    >
      <PickList texts={texts} targets={targets} picked={picked} onPick={setPicked} />
    </Modal>
  );
};
