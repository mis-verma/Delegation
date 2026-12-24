import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Longest delay plus the rise in index.css (.load-in). */
const SETTLED_AFTER_MS = 600;

/** Its children rise in one after another when it first shows. Rows a search or filter adds later just appear. */
export const LoadIn = ({ className, children }: { className?: string; children: ReactNode }) => {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLED_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return <div className={cn(className, !settled && 'load-in')}>{children}</div>;
};
