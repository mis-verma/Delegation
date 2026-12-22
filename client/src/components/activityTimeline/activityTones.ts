export const TONE = {
  primary: 'bg-primary-600',
  success: 'bg-success-strong',
  info: 'bg-info',
  warning: 'bg-alert',
  danger: 'bg-alert',
  coral: 'bg-coral-600',
  muted: 'bg-text-muted',
} as const;

export const ACCENT: Record<keyof typeof TONE, string> = {
  primary: 'border-l-primary-500',
  success: 'border-l-success',
  info: 'border-l-info',
  warning: 'border-l-warning',
  danger: 'border-l-danger',
  coral: 'border-l-coral-500',
  muted: 'border-l-text-muted',
};

export type ActivityTone = keyof typeof TONE;

export const NODE_CLASS = 'absolute -left-11 top-2 z-10 flex size-8 items-center justify-center rounded-full text-white ring-4 ring-surface';

export const ENTRY_CLASS = 'flex flex-col gap-2 rounded-xl border border-border/60 bg-surface-hover/30 px-3.5 py-2.5 transition-colors duration-200 hover:border-border-hover';

export const HEADING_TILE_CLASS = 'flex size-8 items-center justify-center rounded-lg text-white ' + TONE.primary;
