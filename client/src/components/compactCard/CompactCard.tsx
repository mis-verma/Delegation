import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CARD_CLASS, CARD_SELECTED_CLASS } from '../card';
import { Skeleton } from '../skeleton';

// Cards far down a long list are skipped until they come near the screen, so scrolling stays smooth with hundreds of them.
const CARD = `${CARD_CLASS} relative flex min-w-0 flex-col overflow-hidden border border-transparent [content-visibility:auto] [contain-intrinsic-size:auto_15rem] max-sm:[contain-intrinsic-size:auto_4.25rem]`;

interface CompactCardProps {
  lead?: ReactNode;
  title: ReactNode;
  /** Chips or a short line under the title. */
  tags?: ReactNode;
  /** Phones show one plain line in place of the tags, the facts and the footer. */
  phoneLine: readonly (string | null | undefined | false)[];
  /** The one figure a phone keeps, beside the menu. */
  phoneAside?: ReactNode;
  menu?: ReactNode;
  footer?: ReactNode;
  /** Rows of their own under the card's content, on every screen. */
  nested?: ReactNode;
  busy?: boolean;
  selected?: boolean;
  /** Less room inside, for cards that sit five across. */
  small?: boolean;
  children?: ReactNode;
}

/** A full card from sm up; on a phone, a single quiet row whose other actions live in its menu. */
export const CompactCard = ({ lead, title, tags, phoneLine, phoneAside, menu, footer, nested, busy = false, selected = false, small = false, children }: CompactCardProps) => (
  <article
    className={cn(
      CARD,
      'group transition-[border-color,background-color,opacity] duration-150 ease-out hover:border-border-hover',
      selected && CARD_SELECTED_CLASS,
      busy && 'pointer-events-none opacity-60',
    )}
  >
    <div className={cn('flex flex-1 flex-col p-3', small ? 'gap-2' : 'gap-3 sm:p-4')}>
      <div className={cn('flex items-center', small ? 'gap-2.5' : 'gap-3', tags && 'sm:items-start')}>
        {lead}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:gap-1">
          <h3 className="min-w-0">{title}</h3>
          <p className="line-clamp-2 t-meta font-display text-text-muted sm:hidden">{phoneLine.filter(Boolean).join(' · ')}</p>
          {tags && <div className={cn('flex min-w-0 items-center gap-1.5 max-sm:hidden', !small && 'flex-wrap')}>{tags}</div>}
        </div>
        {phoneAside && <div className="relative z-10 shrink-0 sm:hidden">{phoneAside}</div>}
        {menu && <div className="relative z-10 -mr-2 shrink-0 sm:-mt-1.5">{menu}</div>}
      </div>
      {children && <div className={cn('flex flex-1 flex-col max-sm:hidden', small ? 'gap-2' : 'gap-3')}>{children}</div>}
    </div>
    {nested}
    {footer && <div className="border-t border-border/50 max-sm:hidden">{footer}</div>}
  </article>
);

export const CardFacts = ({ children }: { children: ReactNode }) => <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">{children}</dl>;

interface CardFactProps {
  icon: LucideIcon;
  /** Read out in place of the icon. */
  name: string;
  /** For something that is missing. */
  quiet?: boolean;
  /** Takes the whole row. */
  wide?: boolean;
  title?: string;
  className?: string;
  children: ReactNode;
}

export const CardFact = ({ icon: Icon, name, quiet = false, wide = false, title, className, children }: CardFactProps) => (
  <div className={cn('flex min-w-0 items-center gap-1.5', wide && 'col-span-2')} title={title}>
    <dt className="shrink-0">
      <Icon className="size-4 text-text-muted" aria-hidden />
      <span className="sr-only">{name}</span>
    </dt>
    <dd className={cn('min-w-0 truncate t-meta font-display font-medium', quiet ? 'text-text-light' : 'text-text-secondary', className)}>{children}</dd>
  </div>
);

/** The same height as a finished card, so nothing jumps when the list arrives. */
export const CompactCardSkeleton = ({ square = false, facts = 4, score = true, footer = true, small = false }: { square?: boolean; facts?: number; score?: boolean; footer?: boolean; small?: boolean }) => (
  <div className={CARD} aria-hidden>
    <div className={cn('flex flex-1 flex-col p-3', small ? 'gap-2' : 'gap-3 sm:p-4')}>
      <div className={cn('flex items-center sm:items-start', small ? 'gap-2.5' : 'gap-3')}>
        <Skeleton className={cn('shrink-0', small ? 'size-10' : 'size-12', square ? 'rounded-xl' : 'rounded-full')} />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-24 sm:h-6 sm:w-20 sm:rounded-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 max-sm:hidden">
        {Array.from({ length: facts }, (_, i) => <Skeleton key={i} className="h-4" />)}
      </div>
      {score && !small && <Skeleton className="h-11 max-sm:hidden" />}
    </div>
    {footer && <div className="h-11 border-t border-border/50 max-sm:hidden" />}
  </div>
);
