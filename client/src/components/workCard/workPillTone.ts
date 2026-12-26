/** Dot colours for a small fact on a work row. The quiet tones have no dot. Statuses use `StatusChip`, not these. */
export const WORK_PILL_TONE = {
  muted: undefined,
  neutral: undefined,
  active: 'bg-priority-medium',
  review: 'bg-status-verify',
  success: 'bg-success-strong',
  /** Paused or waiting: amber, so it is not mistaken for the red of late or declined. */
  warning: 'bg-gold-deep',
  danger: 'bg-alert',
  urgent: 'bg-alert',
} as const;

export type WorkPillTone = keyof typeof WORK_PILL_TONE;
