import type { StatusChipStatus } from '../../components/statusChip';
import React from 'react';
import { CheckCircle2, Clock, CircleDashed, ShieldCheck, FileEdit, PauseCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Task } from '../../api/task';
import { PRIORITY_CHIP_META } from '../../components/priorityChip';

export const taskCode = (id: string) => `DEL-${id ? id.slice(0, 6).toUpperCase() : '------'}`;

export const PRIORITY_MAP = {
  low: {
    ...PRIORITY_CHIP_META.low,
    className: 'bg-priority-low/10 text-priority-low-ink transition-colors duration-200',
    accent: 'bg-priority-low/35',
    stripe: 'bg-priority-low/35',
    bar: 'bg-priority-low',
  },
  medium: {
    ...PRIORITY_CHIP_META.medium,
    className: 'bg-priority-medium/10 text-priority-medium-ink transition-colors duration-200',
    accent: 'bg-priority-medium/35',
    stripe: 'bg-priority-medium/35',
    bar: 'bg-priority-medium',
  },
  high: {
    ...PRIORITY_CHIP_META.high,
    className: 'bg-priority-high/10 text-priority-high-ink transition-colors duration-200',
    accent: 'bg-priority-high/35',
    stripe: 'bg-priority-high/35',
    bar: 'bg-priority-high',
  },
} satisfies Record<Task['priority'], { label: string; className: string; accent: string; stripe: string; bar: string; solid: string; icon: LucideIcon }>;

export const STATUS_ICON = {
  draft: <FileEdit size={16} className="text-text-muted shrink-0 transition-colors duration-200" strokeWidth={2.5} />,
  todo: <CircleDashed size={16} className="text-status-todo shrink-0 transition-colors duration-200" strokeWidth={2.5} />,
  in_progress: <Clock size={16} className="text-status-progress shrink-0 transition-colors duration-200" strokeWidth={2.5} />,
  pending_approval: <ShieldCheck size={16} className="text-status-approve shrink-0 transition-colors duration-200" strokeWidth={2.5} />,
  done: <CheckCircle2 size={16} className="text-status-done shrink-0 transition-colors duration-200" strokeWidth={2.5} />,
  on_hold: <PauseCircle size={16} className="text-warning shrink-0 transition-colors duration-200" strokeWidth={2.5} />,
} satisfies Record<Task['status'], React.ReactNode>;

/** The status chip each delegation status looks like. */
export const TASK_CHIP_KEY: Record<Task['status'], StatusChipStatus> = {
  draft: 'open',
  todo: 'open',
  in_progress: 'in_progress',
  pending_approval: 'pending_approval',
  done: 'completed',
  on_hold: 'on_hold',
};

export const MOVABLE_STATUSES: Task['status'][] = ['todo', 'in_progress', 'on_hold', 'pending_approval', 'done'];

export const STATUS_LABEL = {
  draft: 'Draft',
  todo: 'To do',
  in_progress: 'In progress',
  pending_approval: 'Waiting for approval',
  done: 'Done',
  on_hold: 'On hold',
} satisfies Record<Task['status'], string>;

export const TASK_SCORE: Record<Task['status'], number> = {
  draft: 0,
  todo: 0,
  
  in_progress: 0.25,
  pending_approval: 0.75,
  done: 1,
  on_hold: 0,
};

export const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0, 0);

export const taskScorePercent = (status: Task['status']) => Math.round(TASK_SCORE[status] * 100);

export const NEXT_STATUS: Record<Task['status'], Task['status'] | null> = {

  draft: 'todo',
  todo: 'in_progress',
  in_progress: 'pending_approval',
  pending_approval: null,
  done: null,
  on_hold: 'in_progress',
};