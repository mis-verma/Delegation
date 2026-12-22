import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** The one badge shape the app uses for counts and statuses: a soft tint, a faint border in the same tone, coloured text and icon. */
export const BADGE_BASE =
  'inline-flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-lg border px-2.5 t-meta font-display font-semibold leading-tight whitespace-nowrap tabular-nums';

/** Red and green are solid with white text, so a problem or a win reads at a glance. Deep shades keep white text readable. */
export const SOLID_RED = 'border-transparent bg-alert text-white';
export const SOLID_GREEN = 'border-transparent bg-success-strong text-white';
/** Critical priority is the one other solid badge: red running into pink. */
const SOLID_CRITICAL = 'border-transparent bg-linear-to-r from-priority-high to-priority-critical text-white';

/** Every other tone is a soft badge: tinted fill, faint border, coloured text. */
const LOOKS: { match: RegExp; box: string; text: string; solid?: boolean }[] = [
  { match: /bg-(danger|warning|vivid-red|alert)/, box: SOLID_RED, text: 'text-white', solid: true },
  { match: /bg-priority-critical/, box: SOLID_CRITICAL, text: 'text-white', solid: true },
  { match: /bg-priority-low/, box: 'border-priority-low/25 bg-priority-low/10', text: 'text-priority-low-ink' },
  { match: /bg-priority-medium/, box: 'border-priority-medium/25 bg-priority-medium/10', text: 'text-priority-medium-ink' },
  { match: /bg-priority-high/, box: 'border-priority-high/25 bg-priority-high/10', text: 'text-priority-high-ink' },
  { match: /bg-(success|vivid-green)/, box: SOLID_GREEN, text: 'text-white', solid: true },
  { match: /bg-vivid-sky/, box: 'border-vivid-sky/25 bg-vivid-sky/10', text: 'text-vivid-sky-text' },
  { match: /bg-vivid-blue/, box: 'border-vivid-blue/25 bg-vivid-blue/10', text: 'text-vivid-blue-text' },
  { match: /bg-info/, box: 'border-info/25 bg-info/10 dark:bg-info/15', text: 'text-info' },
  { match: /bg-coral/, box: 'border-coral-500/25 bg-coral-500/10', text: 'text-coral-600 dark:text-coral-300' },
  { match: /bg-(text-muted|text-light|text-secondary|border|surface)/, box: 'border-border bg-surface-hover/70', text: 'text-text-secondary' },
  { match: /bg-primary/, box: 'border-primary-500/25 bg-primary-500/10 dark:bg-primary-500/15', text: 'text-primary-800 dark:text-primary-200' },
];

const DISC = { box: 'border-border/60 bg-surface', text: 'text-text' };
const NEUTRAL = { box: 'border-border bg-surface-hover/70', text: 'text-text-secondary' };

/** "361 on time" reads number first: the figure bold, the words a step lighter. */
const LEADING_FIGURE = /^([+\-−]?[\d.,]+(?:%|[KL])?)(\s.+)$/;

export const BadgeLabel = ({ children }: { children: ReactNode }) => {
  const match = typeof children === 'string' ? LEADING_FIGURE.exec(children) : null;
  if (!match) return <>{children}</>;
  return (
    <>
      <span className="font-bold">{match[1]}</span>
      <span className="font-medium">{match[2]}</span>
    </>
  );
};

export interface IconChipProps {
  icon?: LucideIcon | false;
  label: ReactNode;
  tone?: string;
  toneStyle?: CSSProperties;
  className?: string;
  labelClassName?: string;
  title?: string;
  iconOnlyOnMobile?: boolean;
  soft?: boolean;
  /** The look of a priority button at rest: a plain box, a round icon in the tone, normal text. */
  disc?: boolean;
  children?: ReactNode;
}

export const IconChip = ({ icon: Icon, label, tone = 'bg-primary-600 dark:bg-primary-400', toneStyle, className, title, labelClassName, iconOnlyOnMobile = false, disc = false, children }: IconChipProps) => {
  const iconOnly = iconOnlyOnMobile && !!Icon;
  const look = toneStyle || disc ? undefined : LOOKS.find((l) => l.match.test(tone));
  // An identity colour (a department, a label, an event type) has no soft twin, so it stays a small solid disc on a neutral badge.
  const identity = !look && !!Icon;
  const frame = disc ? DISC : look ?? NEUTRAL;
  return (
    <span
      title={title ?? (iconOnly && typeof label === 'string' ? label : undefined)}
      className={cn(
        BADGE_BASE,
        frame.box,
        frame.text,
        Icon && 'pl-2',
        identity && 'pl-1',
        iconOnly && 'max-sm:size-7 max-sm:justify-center max-sm:gap-0 max-sm:border-0 max-sm:bg-transparent max-sm:p-0',
        className,
        // A caller's own tint or text colour must not wash out a solid badge.
        look?.solid && look.box,
      )}
    >
      {Icon && (identity ? (
        <span className={cn('flex size-5 shrink-0 items-center justify-center text-white', disc ? 'rounded-full' : 'rounded-md', tone)} style={toneStyle} aria-hidden="true">
          <Icon className="size-3 text-white!" strokeWidth={2.5} />
        </span>
      ) : (
        <Icon className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
      ))}
      <span className={cn('min-w-0 truncate', iconOnly && 'max-sm:sr-only', labelClassName, look?.solid && 'text-white')}>{disc ? label : <BadgeLabel>{label}</BadgeLabel>}</span>
      {iconOnly ? <span className="contents max-sm:hidden">{children}</span> : children}
    </span>
  );
};
