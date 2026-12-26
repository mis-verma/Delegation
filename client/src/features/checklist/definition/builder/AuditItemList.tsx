import { useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ChevronDown, Plus, ShieldAlert, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dropdown, SmoothRows, SmoothShow } from '../../../../components';
import { mergeItems, splitItems } from './auditLists';

const POINT_CHOICES = [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 100];

const ROW_BUTTON =
  'flex h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-[background-color,color,scale] duration-150 ease-out active:scale-90 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-11 pointer-coarse:min-w-10';

const pointText = (value: number) => `${value} ${value === 1 ? 'point' : 'points'}`;

interface AuditItemListProps {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  critical: readonly string[];
  onToggleCritical: (name: string) => void;
  points: Readonly<Record<string, number>>;
  onPointsChange: (name: string, points: number) => void;
}

/** The things to tick on one list, a row each: its points, whether missing it fails the person, and remove. */
export const AuditItemList = ({ label, items, onChange, critical, onToggleCritical, points, onPointsChange }: AuditItemListProps) => {
  const [text, setText] = useState('');
  const typed = splitItems(text);
  const allThere = typed.length > 0 && mergeItems(items, typed).length === items.length;

  const add = (more: string[]) => {
    const next = mergeItems(items, more);
    if (next.length > items.length) onChange(next);
    setText('');
  };
  const addTyped = () => {
    if (typed.length > 0 && !allThere) add(typed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    addTyped();
  };
  // A one-line box drops the line breaks of a pasted column, which would run its items together.
  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted.trim().includes('\n')) return;
    e.preventDefault();
    add(splitItems(`${text}\n${pasted}`));
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-col divide-y divide-border/60 rounded-xl border border-border bg-surface transition-colors duration-150 focus-within:border-border-hover">
        <SmoothRows label={label} items={items} rowKey={(name) => name} className="flex flex-col divide-y divide-border/60">
          {(name) => {
            const isCritical = critical.includes(name);
            const worth = points[name] ?? 1;
            return (
              <div className="flex min-h-11 items-center gap-0.5 pl-3 pr-1 sm:min-h-10">
                <span className="min-w-0 flex-1 break-words py-1.5 text-sm font-display font-semibold leading-snug text-text">{name}</span>
                <Dropdown
                  align="end"
                  title={`Points for ${name}`}
                  trigger={(
                    <button type="button" aria-label={`${name} is worth ${pointText(worth)}. Change points`} className={cn(ROW_BUTTON, 'gap-0.5 px-2 t-meta font-display font-semibold tabular-nums hover:bg-surface-hover hover:text-text', worth !== 1 && 'text-text')}>
                      {worth} pt
                      <ChevronDown className="size-3.5" aria-hidden />
                    </button>
                  )}
                  items={POINT_CHOICES.map((value) => ({ label: pointText(value), onClick: () => onPointsChange(name, value) }))}
                />
                <button
                  type="button"
                  onClick={() => onToggleCritical(name)}
                  aria-pressed={isCritical}
                  aria-label={`${name} is critical`}
                  title={isCritical ? 'Critical: missing it fails the person' : 'Mark as critical'}
                  className={cn(ROW_BUTTON, 'hover:bg-danger/10')}
                >
                  <span className={cn('flex size-6 items-center justify-center rounded-full transition-[background-color,color,scale] duration-200 ease-out', isCritical ? 'bg-alert text-white' : 'scale-90')}><ShieldAlert className="size-3.5" aria-hidden /></span>
                </button>
                <button type="button" onClick={() => onChange(items.filter((item) => item !== name))} aria-label={`Remove ${name}`} className={cn(ROW_BUTTON, 'hover:bg-danger/10 hover:text-danger')}>
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            );
          }}
        </SmoothRows>
        <div className="flex min-h-11 items-center gap-1 pl-3 pr-1 sm:min-h-10">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onBlur={addTyped}
            enterKeyHint="done"
            placeholder={items.length > 0 ? 'Add another' : 'e.g. ID card, name badge'}
            aria-label={`Add to ${label}`}
            className="h-10 min-w-0 flex-1 bg-transparent text-base font-display text-text outline-none placeholder:text-text-light sm:text-sm"
          />
          {typed.length > 0 && !allThere && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={addTyped} aria-label="Add" className={cn(ROW_BUTTON, 'duration-150 animate-in fade-in zoom-in-75')}>
              <span className="flex size-7 items-center justify-center rounded-full bg-primary-600 text-white"><Plus className="size-4" aria-hidden /></span>
            </button>
          )}
        </div>
      </div>
      <SmoothShow show={allThere}><p role="status" className="pt-1.5 t-meta font-medium text-danger">Already in this list.</p></SmoothShow>
    </div>
  );
};
