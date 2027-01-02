import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { placeAt } from './placeMemory';

/** The place of this page in the history, with a name for one thing on it. */
export const useBackSlot = (name: string) => `${useLocation().key}|${name}`;

/** `useState` that going back finds as it was left. `name` is unique on the page. */
export const useKeptOnBack = <T,>(name: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] => {
  const { key } = useLocation();
  const steppedBack = useNavigationType() === 'POP';
  const [value, setValue] = useState<T>(() => {
    const kept = placeAt(key).kept;
    if (kept.has(name)) return kept.get(name) as T;
    return initial instanceof Function ? initial() : initial;
  });
  const [seenKey, setSeenKey] = useState(key);
  if (key !== seenKey) {
    setSeenKey(key);
    const kept = steppedBack ? placeAt(key).kept : undefined;
    if (kept?.has(name)) setValue(() => kept.get(name) as T);
  }
  useEffect(() => { placeAt(key).kept.set(name, value); }, [key, name, value]);
  return [value, setValue];
};
