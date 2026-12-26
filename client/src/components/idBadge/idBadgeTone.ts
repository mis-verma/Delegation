export interface BadgeTone {
  /** The tinted top band; its text colour also draws the band's hairline pattern. */
  band: string;
  /** Solid fill for an icon tile sitting on the band. */
  solid: string;
}

const TONES: readonly BadgeTone[] = [
  { band: 'bg-primary-500/15 text-primary-700 dark:bg-primary-500/25 dark:text-primary-200', solid: 'bg-primary-600' },
  { band: 'bg-gold/25 text-gold-deep dark:bg-gold/20 dark:text-gold', solid: 'bg-gold-deep' },
  { band: 'bg-success/15 text-success-strong dark:bg-success/20 dark:text-success', solid: 'bg-success' },
  { band: 'bg-status-approve/15 text-status-approve dark:bg-status-approve/25 dark:text-vivid-sky-text', solid: 'bg-status-approve' },
  { band: 'bg-coral-500/20 text-coral-700 dark:bg-coral-500/30 dark:text-coral-300', solid: 'bg-coral-500' },
]

export const MUTED_TONE: BadgeTone = { band: 'bg-surface-hover text-text-light', solid: 'bg-solid-muted' };

/** The same key always gets the same colour, so a department's card and its people's cards match. */
export const badgeTone = (key: string | null | undefined): BadgeTone => {
  if (!key) return MUTED_TONE;
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
};
