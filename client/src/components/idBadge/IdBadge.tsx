import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BadgeTone } from './idBadgeTone';

const TILE_SIZE = { md: 'size-11 [&_svg]:size-5', lg: 'size-14 [&_svg]:size-6' } as const;

/** The square photo stand-in for a department, store or role badge. */
export const BadgeIconTile = ({ icon: Icon, tone, size = 'lg' }: { icon: LucideIcon; tone: BadgeTone; size?: keyof typeof TILE_SIZE }) => (
  <span className={cn('flex items-center justify-center rounded-2xl text-white', TILE_SIZE[size], tone.solid)} aria-hidden>
    <Icon strokeWidth={2} />
  </span>
);
