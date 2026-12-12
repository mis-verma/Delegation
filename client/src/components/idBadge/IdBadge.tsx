import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '../skeleton';
import { MUTED_TONE, type BadgeTone } from './idBadgeTone';

const LEAD_SHAPE = { round: 'rounded-full', square: 'rounded-2xl' } as const;

const BADGE_CLASS =
  'group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/50 bg-surface transition-colors duration-150 ease-out hover:border-border-hover';

interface IdBadgeProps {
  tone: BadgeTone;
  /** Inactive records: grey band, quieter body. */
  muted?: boolean;
  /** Fades the card and blocks taps while a save is running. */
  busy?: boolean;
  /** A short fact printed on the band, such as the department or store. */
  band?: ReactNode;
  /** The menu button, top right on the band. */
  actions?: ReactNode;
  /** Avatar or icon tile; it overlaps the band like a photo on a staff card. */
  lead: ReactNode;
  /** Round for a person's photo, square for a department, store or role tile. */
  leadShape?: keyof typeof LEAD_SHAPE;
  /** Sits beside the lead, under the band. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A staff ID card: tinted band, overlapping photo, details below. Used by People, Departments, Stores and Roles. */
export const IdBadge = ({ tone, muted = false, busy = false, band, actions, lead, leadShape = 'round', aside, className, children }: IdBadgeProps) => (
  <article className={cn(BADGE_CLASS, muted && 'bg-surface-hover/30', busy && 'pointer-events-none opacity-60', className)}>
    <div className={cn('badge-band flex h-16 items-start gap-2 pl-4 pr-1.5 pt-0.5 sm:pl-5', muted ? MUTED_TONE.band : tone.band)}>
      <div className="flex min-h-11 min-w-0 flex-1 items-center sm:min-h-9">{band}</div>
      {actions && <div className="relative z-10 shrink-0">{actions}</div>}
    </div>
    <div className="flex flex-1 flex-col gap-3 px-4 pb-4 sm:px-5 sm:pb-5">
      <div className="-mt-7 flex items-end justify-between gap-2">
        <div className={cn('relative flex shrink-0 ring-4 ring-surface', LEAD_SHAPE[leadShape], muted && 'opacity-60 grayscale')}>{lead}</div>
        {aside && <div className="relative flex min-w-0 items-center">{aside}</div>}
      </div>
      {children}
    </div>
  </article>
);

/** The text on a badge's band: icon and a short label. */
export const BadgeBandLabel = ({ icon, label, title }: { icon: ReactNode; label: string; title?: string }) => (
  <span className="flex min-w-0 items-center gap-1.5 t-meta font-display font-semibold" title={title ?? label}>
    <span className="shrink-0 [&_svg]:size-3.5" aria-hidden>{icon}</span>
    <span className="min-w-0 truncate">{label}</span>
  </span>
);

export const IdBadgeSkeleton = ({ lines = 3, leadShape = 'round' }: { lines?: number; leadShape?: keyof typeof LEAD_SHAPE }) => (
  <div className="flex flex-col overflow-hidden rounded-2xl border border-border/50 bg-surface" aria-hidden>
    <div className="h-16 bg-surface-hover" />
    <div className="flex flex-col gap-3 px-4 pb-4 sm:px-5 sm:pb-5">
      <div className={cn('relative -mt-7 w-fit ring-4 ring-surface', LEAD_SHAPE[leadShape])}>
        <Skeleton className={cn('size-14', LEAD_SHAPE[leadShape])} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      {Array.from({ length: lines }).map((_, i) => <Skeleton key={i} className={cn('w-full rounded-xl', i === lines - 1 ? 'h-14' : 'h-10')} />)}
    </div>
  </div>
);

const TILE_SIZE = { md: 'size-11 [&_svg]:size-5', lg: 'size-14 [&_svg]:size-6' } as const;

/** The square photo stand-in for a department, store or role badge. */
export const BadgeIconTile = ({ icon: Icon, tone, size = 'lg' }: { icon: LucideIcon; tone: BadgeTone; size?: keyof typeof TILE_SIZE }) => (
  <span className={cn('flex items-center justify-center rounded-2xl text-white', TILE_SIZE[size], tone.solid)} aria-hidden>
    <Icon strokeWidth={2} />
  </span>
);
