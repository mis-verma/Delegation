/** Red and green are solid with white text; the rest stay soft. Statuses use `StatusChip`, not these. */
export const WORK_PILL_TONE = {
  muted: 'bg-surface-hover text-text-muted',
  neutral: 'bg-surface-hover text-text-secondary',
  active: 'bg-primary-500/15 text-primary-700 dark:text-primary-300',
  review: 'bg-gold/15 text-gold-deep dark:text-gold',
  success: 'bg-success-strong text-white',
  /** Paused or waiting: amber, so it is not mistaken for the red of late or declined. */
  warning: 'bg-gold/15 text-gold-deep dark:text-gold',
  danger: 'bg-alert text-white',
  urgent: 'bg-alert text-white',
  priorityLow: 'bg-priority-low/10 text-priority-low-ink',
  priorityMedium: 'bg-priority-medium/10 text-priority-medium-ink',
  priorityHigh: 'bg-priority-high/10 text-priority-high-ink',
  priorityCritical: 'bg-linear-to-r from-priority-high to-priority-critical text-white',
} as const;

export type WorkPillTone = keyof typeof WORK_PILL_TONE;
