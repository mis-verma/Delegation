import { useSyncExternalStore } from 'react';

const ENABLED_KEY = 'karya-writing-help';
const IGNORED_KEY = 'karya-writing-ignored';
const IGNORED_LIMIT = 500;
const CHANGE_EVENT = 'karya-writing-help-change';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse: the choice then lasts until the page closes.
  }
};

const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
};

const setEnabled = (on: boolean) => {
  write(ENABLED_KEY, on ? 'on' : 'off');
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

export const useWritingHelpEnabled = () => [useSyncExternalStore(subscribe, () => read(ENABLED_KEY) !== 'off'), setEnabled] as const;

const readIgnored = (): Set<string> => {
  try {
    const saved: unknown = JSON.parse(read(IGNORED_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
};

let ignored: Set<string> | null = null;

/** What the person called correct on this device. */
export const ignoredIssues = (): ReadonlySet<string> => (ignored ??= readIgnored());

export const ignoreIssue = (key: string) => {
  ignored = new Set([...ignoredIssues(), key].slice(-IGNORED_LIMIT));
  write(IGNORED_KEY, JSON.stringify([...ignored]));
};
