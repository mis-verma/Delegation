import { useCallback, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SheetGrabHandle } from '../../../components/sheetGrabHandle';
import { Popover, PopoverAnchor, PopoverContent } from '../../../components/ui/popover';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../../../components/ui/sheet';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useCloseOnBack } from '../../../lib/useCloseOnBack';
import { DAY_CELL_ATTR } from './dayCell';
import type { DayPopupPlace } from './useDayPopup';

const ICON_BUTTON = 'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 ease-out hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-muted sm:size-8';

interface DayPopupShellProps {
  place: DayPopupPlace;
  title: string;
  subtitle: ReactNode;
  lead: ReactNode;
  footer?: ReactNode;
  /** Moves to the nearest earlier or later day with something in it. Left out at either end. */
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** One day opened from a fill grid: a popover beside the cell, or a sheet from the bottom on a phone. One height for every day, so nothing jumps while stepping through them. */
export const DayPopupShell = ({ place, title, subtitle, lead, footer, onPrev, onNext, onClose, children }: DayPopupShellProps) => {
  const phone = useMediaQuery('(max-width: 639px)');
  const { open, anchor, cell } = place;
  useCloseOnBack(open && phone, onClose);
  const sheetRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor]);

  const onKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' && onPrev) { e.preventDefault(); onPrev(); }
    if (e.key === 'ArrowRight' && onNext) { e.preventDefault(); onNext(); }
  }, [onPrev, onNext]);

  const body = (
    <>
      <header className={cn('flex shrink-0 items-center gap-3 border-b border-border/60 py-2 pl-4 pr-2 sm:py-3', phone && 'touch-none pt-0')}>
        {lead}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="line-clamp-1 break-all t-card font-display font-bold leading-snug text-text">{title}</p>
          <p className="t-meta font-medium leading-snug text-text-muted" aria-live="polite">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Earlier day" title="Earlier day" className={ICON_BUTTON}><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" onClick={onNext} disabled={!onNext} aria-label="Later day" title="Later day" className={ICON_BUTTON}><ChevronRight size={16} aria-hidden="true" /></button>
          <button type="button" onClick={onClose} aria-label="Close" className={ICON_BUTTON}><X size={18} aria-hidden="true" /></button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar">
        {/* On a phone always a hair taller than its box, so a drag scrolls this list and never the page behind it. */}
        <div className="flex flex-col gap-3 p-4 max-sm:min-h-[calc(100%+1px)]">{children}</div>
      </div>
      {footer && <footer className={cn('flex shrink-0 items-center gap-2 border-t border-border/60 p-3', phone && 'touch-none pb-[max(0.75rem,env(safe-area-inset-bottom))]')}>{footer}</footer>}
    </>
  );

  if (phone) {
    return (
      // Not a modal sheet: locking the page makes the browser restyle the whole grid on every tap, which a phone feels.
      // The backdrop below covers the page instead, takes the outside tap and stops it scrolling.
      <Sheet modal={false} open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
        {createPortal(
          <div
            aria-hidden="true"
            className={cn('fixed inset-0 z-[59] touch-none bg-black/50 transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none', !open && 'pointer-events-none opacity-0')}
          />,
          document.body,
        )}
        <SheetContent
          ref={sheetRef}
          side="bottom"
          showCloseButton={false}
          aria-modal="true"
          onOpenAutoFocus={(e) => { e.preventDefault(); sheetRef.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="flex h-[78dvh] flex-col gap-0 overflow-hidden rounded-t-2xl p-0 pb-0 shadow-none"
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          <SheetDescription className="sr-only">What was filled on this day.</SheetDescription>
          <SheetGrabHandle targetRef={sheetRef} onClose={onClose} />
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        ref={contentRef}
        align="center"
        sideOffset={8}
        collisionPadding={16}
        tabIndex={-1}
        aria-label={title}
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(e) => { e.preventDefault(); contentRef.current?.focus({ preventScroll: true }); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); cell.focus({ preventScroll: true }); }}
        onInteractOutside={(e) => { if (e.target instanceof Element && e.target.closest(`[${DAY_CELL_ATTR}]`)) e.preventDefault(); }}
        className="flex h-[30rem] max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-2rem)] flex-col overflow-hidden p-0"
      >
        {body}
      </PopoverContent>
    </Popover>
  );
};
