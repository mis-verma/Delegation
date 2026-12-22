import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export const ScheduleNote = ({ tone = 'muted', children }: { tone?: 'muted' | 'danger'; children: ReactNode }) => (
  <p className={cn(tone === 'danger' ? 'flex items-start gap-1.5 text-sm font-medium text-danger' : 't-meta text-text-muted')}>
    {tone === 'danger' && <span className="flex h-lh shrink-0 items-center"><AlertCircle size={16} aria-hidden="true" /></span>}
    <span className="min-w-0">{children}</span>
  </p>
);
