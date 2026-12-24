import { useId, useRef, useEffect, type KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { VIEW_ICONS } from './viewIconMap';
import { cn } from '@/lib/utils';
import { TOGGLE_ITEM, TOGGLE_OFF, TOGGLE_ON, TOGGLE_SIZE_SM, TOGGLE_TRACK, TogglePill } from '../slidingTabs';
import type { ViewIcon } from './viewIcons';

export interface ViewTab<V extends string> {
  key: V;
  label: string;
  icon?: LucideIcon | ViewIcon;
  mobileHidden?: boolean;
}

interface ViewToggleProps<V extends string> {
  tabs: ViewTab<V>[];
  value: V;
  onChange: (key: V) => void;
  storageKey?: string;
  shortcuts?: boolean;
  /** Icons alone at every width, for a toolbar with a lot beside it. The name stays in the tooltip. */
  iconOnly?: boolean;
}

const isTypingTarget = (el: EventTarget | null) => {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

export function ViewToggle<V extends string>({ tabs, value, onChange, storageKey, shortcuts = true, iconOnly = false }: ViewToggleProps<V>) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pillId = useId();

  const pick = (key: V) => {
    onChange(key);
    if (!storageKey) return;
    try { window.localStorage.setItem(storageKey, key); } catch { }
  };

  useEffect(() => {
    if (!storageKey) return;
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(storageKey); } catch { return; }
    const tab = tabs.find((t) => t.key === saved);
    if (!tab || tab.key === value) return;
    if (tab.mobileHidden && window.matchMedia('(max-width: 639px)').matches) return;
    onChange(tab.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const visibleKeys = (): V[] => {
    const small = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;
    return tabs.filter((t) => !t.mobileHidden || !small).map((t) => t.key);
  };
  useEffect(() => {
    if (!shortcuts) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1) return;
      const key = visibleKeys()[n - 1];
      if (!key) return;
      e.preventDefault();
      pick(key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shortcuts, tabs, onChange, storageKey]);

  useEffect(() => {
    const activeTab = tabs.find((t) => t.key === value);
    if (!activeTab?.mobileHidden) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const fallToVisible = () => {
      if (!mq.matches) return;
      const firstVisible = tabs.find((t) => !t.mobileHidden);
      if (firstVisible) onChange(firstVisible.key);
    };
    fallToVisible();
    mq.addEventListener('change', fallToVisible);
    return () => mq.removeEventListener('change', fallToVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex === null) return;
    e.preventDefault();
    pick(tabs[nextIndex].key);
    buttonRefs.current[nextIndex]?.focus();
  };

  // With one view left on a phone there is nothing to switch between, so the track goes too.
  // Pure CSS, so it matches what the mobileHidden classes below already do at the same width.
  const lockedOnPhone = tabs.filter((tab) => !tab.mobileHidden).length <= 1;

  return (
    <div role="tablist" className={cn(TOGGLE_TRACK, lockedOnPhone && 'max-sm:hidden')}>
      {tabs.map((tab, index) => {
        const Icon = VIEW_ICONS[tab.key] ?? tab.icon;
        return (
        <button
          key={tab.key}
          ref={(el) => { buttonRefs.current[index] = el; }}
          type="button"
          role="tab"
          aria-selected={value === tab.key}
          tabIndex={value === tab.key ? 0 : -1}
          onClick={() => pick(tab.key)}
          onKeyDown={(e) => handleKeyDown(e, index)}
          title={shortcuts ? `${tab.label} view (press ${tabs.indexOf(tab) + 1})` : `${tab.label} view`}
          aria-label={`${tab.label} view`}
          className={cn(TOGGLE_ITEM, TOGGLE_SIZE_SM, 'gap-1.5 px-3', tab.mobileHidden && 'max-sm:hidden', value === tab.key ? TOGGLE_ON : TOGGLE_OFF)}
        >
          {value === tab.key && <TogglePill id={`${pillId}-pill`} />}
          <span className="relative z-10 inline-flex items-center gap-1.5">
            {Icon && <Icon size={16} strokeWidth={2.25} className={value === tab.key ? 'text-primary-700 dark:text-primary-300' : 'text-text-muted'} />}
            {!iconOnly && <span className="hidden md:inline">{tab.label}</span>}
          </span>
        </button>
        );
      })}
    </div>
  );
}
