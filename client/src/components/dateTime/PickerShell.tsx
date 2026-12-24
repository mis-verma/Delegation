import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useCloseOnBack } from '../../lib/useCloseOnBack';
import { cn } from '@/lib/utils';
import { SheetGrabHandle } from '../sheetGrabHandle';
import { FLOATING_EDGE } from '../ui/floating';
import { LIST_MAX_HEIGHT, makeRoom, placeList, scrollingFormOf, settleNow, type Placement } from '../dropdown/listPlacement';
import { PICKER_SHEET_QUERY } from './calendarCore';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

/** A calendar starts on its day, a list on its search box. */
const focusFirstControl = (container: HTMLElement | null) => {
  if (!container || isCoarsePointer()) return;
  const day = container.querySelector<HTMLElement>('button[data-day][tabindex="0"]');
  (day ?? container.querySelector<HTMLElement>('input[type="search"], input[type="text"]') ?? container.querySelector<HTMLElement>('[role="listbox"]'))?.focus({ preventScroll: true });
};

/** A sheet of options takes this much of the screen at most, and keeps the height it opened with while a search shortens the list. */
const SHEET_SHARE = 0.62;
const holdSheetHeight = (sheet: HTMLElement | null) => {
  if (!sheet || !window.matchMedia('(max-width: 639px)').matches) return;
  const most = Math.round(window.innerHeight * SHEET_SHARE);
  sheet.style.maxHeight = `min(${most}px, 92dvh)`;
  sheet.style.minHeight = `min(${Math.min(sheet.offsetHeight, most)}px, 92dvh)`;
};

interface ListPlace extends Placement { align: 'start' | 'center' | 'end' }

/** Settles where a list goes before it is first drawn, so it never flips or resizes in front of the reader. */
const useListPlace = (enabled: boolean, open: boolean, align: ListPlace['align'], maxHeight: number) => {
  const fieldRef = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<ListPlace | null>(null);
  const giveBack = useRef<(() => void) | null>(null);

  const settle = useCallback((popup: HTMLElement | null) => {
    const field = fieldRef.current;
    if (!enabled || !popup || !field) return;
    // Once a form has slid for this list it stays put until the list closes.
    const form = giveBack.current ? null : scrollingFormOf(field);
    if (form) settleNow(form);
    const box = field.getBoundingClientRect();
    const formBox = form?.getBoundingClientRect();
    const loading = !!popup.querySelector('[aria-busy="true"]');
    // Measured at its final width and free of the last height it was given.
    popup.parentElement?.style.setProperty('--radix-popper-anchor-width', `${box.width}px`);
    const given = popup.style.maxHeight;
    popup.style.maxHeight = `${maxHeight}px`;
    const wanted = loading ? maxHeight : popup.offsetHeight;
    popup.style.maxHeight = given;
    const next = placeList({
      field: box,
      form: form && formBox ? { top: formBox.top, bottom: formBox.bottom, canScroll: form.scrollHeight - form.clientHeight - form.scrollTop } : undefined,
      screenHeight: window.innerHeight,
      wanted,
      maxHeight,
    });
    const spills = align === 'start' && box.left + popup.offsetWidth > window.innerWidth - FLOATING_EDGE;
    setPlace({ ...next, align: spills ? 'end' : align });
    if (form && next.slide > 0) giveBack.current = makeRoom(form, next);
  }, [enabled, align, maxHeight]);

  useEffect(() => {
    if (!enabled || !open) return;
    const again = () => settle(document.querySelector<HTMLElement>('[data-list-popup]'));
    window.addEventListener('resize', again);
    // A field that shows its picks as chips can grow a line while the list is open.
    let height = fieldRef.current?.offsetHeight;
    const watch = new ResizeObserver(() => {
      if (fieldRef.current?.offsetHeight === height) return;
      height = fieldRef.current?.offsetHeight;
      again();
    });
    if (fieldRef.current) watch.observe(fieldRef.current);
    return () => {
      window.removeEventListener('resize', again);
      watch.disconnect();
    };
  }, [enabled, open, settle]);

  // The form settles back as the list leaves, not after it has gone.
  useEffect(() => {
    if (!open) return;
    return () => {
      giveBack.current?.();
      giveBack.current = null;
    };
  }, [open]);

  return { fieldRef, place, settle };
};

interface PickerShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  triggerAside?: ReactNode;
  wrapperClassName?: string;
  bare?: boolean;
  title: string;
  sheetFooter?: ReactNode;
  popoverClassName?: string;
  align?: 'start' | 'center' | 'end';
  /** For a list of options: it opens under its field at the field's width, keeps to one height, and scrolls inside itself. */
  list?: boolean;
  /** How tall a list may get beside its field. */
  listHeight?: number;
  children: ReactNode;
}

export const PickerShell = ({
  open, onOpenChange, trigger, triggerAside, wrapperClassName, bare = false, title, sheetFooter, popoverClassName, align = 'start', list = false, listHeight = LIST_MAX_HEIGHT, children,
}: PickerShellProps) => {
  const sheet = useMediaQuery(PICKER_SHEET_QUERY);
  useCloseOnBack(open && sheet, () => onOpenChange(false));
  const bodyRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { fieldRef, place, settle } = useListPlace(list && !sheet, open, align, listHeight);
  const attachPopover = useCallback((node: HTMLDivElement | null) => {
    popoverRef.current = node;
    settle(node);
  }, [settle]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const attachSheet = useCallback((node: HTMLDivElement | null) => {
    sheetRef.current = node;
    if (list) holdSheetHeight(node);
    else node?.style.removeProperty('max-height');
  }, [list]);
  const openWithArrow = (e: KeyboardEvent) => {
    if (!list || open || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    onOpenChange(true);
  };

  if (sheet) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        {bare ? (
          <DialogTrigger asChild>{trigger}</DialogTrigger>
        ) : (
          <div className={cn('relative', wrapperClassName)}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            {triggerAside}
          </div>
        )}
        <DialogContent
          ref={attachSheet}
          showCloseButton={false}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            focusFirstControl(bodyRef.current);
          }}
          // A finger closed the sheet: handing focus back to the field would leave it ringed in blue as if it were in error or still open.
          onCloseAutoFocus={(e) => { if (isCoarsePointer()) e.preventDefault(); }}
          overlayClassName={cn(list && 'max-sm:data-[state=open]:duration-240 max-sm:data-[state=closed]:duration-180')}
          className={cn(
            'p-0 sm:p-0 pb-0 sm:pb-0 gap-0 flex flex-col rounded-t-2xl max-h-[92dvh] overflow-hidden sm:w-fit sm:min-w-96 sm:max-w-[calc(100vw-1.5rem)]',
            list && 'max-sm:max-h-[62dvh] max-sm:data-[state=open]:duration-240 max-sm:data-[state=closed]:duration-180',
          )}
        >
          {/* Held sideways the sheet is centred, so there is nothing to drag down. */}
          <div className="contents sm:hidden">
            <SheetGrabHandle targetRef={sheetRef} onClose={() => onOpenChange(false)} />
          </div>
          <div className="shrink-0 flex items-center justify-between gap-3 pl-5 pr-2 pb-1 sm:pt-3">
            <DialogTitle className="t-section font-display font-semibold text-text">{title}</DialogTitle>
            {/* Sideways there is no room for a footer, so the confirm button sits here, in view without scrolling. */}
            {sheetFooter && <div className="ml-auto hidden w-56 sm:block">{sheetFooter}</div>}
            <DialogClose
              aria-label="Close"
              className="flex items-center justify-center size-11 rounded-full text-text-muted transition-colors duration-150 ease-out pointer-fine:hover:text-text pointer-fine:hover:bg-surface-hover active:bg-surface-hover cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
            >
              <X size={18} />
            </DialogClose>
          </div>
          <DialogDescription className="sr-only">Make your choice below.</DialogDescription>
          <div ref={bodyRef} className={cn('flex-1 min-h-0 px-4 flex flex-col gap-3', !list && 'overflow-y-auto overscroll-contain', sheetFooter ? 'pb-4' : 'pb-[max(1rem,env(safe-area-inset-bottom))]')}>{children}</div>
          {sheetFooter && (
            <div className="shrink-0 border-t border-border/60 px-4 sm:hidden pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{sheetFooter}</div>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Popover open={open} modal onOpenChange={onOpenChange}>
      {bare ? (
        <PopoverTrigger ref={fieldRef} onKeyDown={openWithArrow} asChild>{trigger}</PopoverTrigger>
      ) : (
        <div className={cn('relative', wrapperClassName)}>
          <PopoverTrigger ref={fieldRef} onKeyDown={openWithArrow} asChild>{trigger}</PopoverTrigger>
          {triggerAside}
        </div>
      )}
      <PopoverContent
        ref={attachPopover}
        align={list ? place?.align ?? align : align}
        {...(list && { side: place?.side ?? 'bottom', avoidCollisions: false, 'data-list-popup': '', style: { maxHeight: place?.maxHeight ?? listHeight } })}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          focusFirstControl(popoverRef.current);
        }}
        className={cn(
          list
            ? 'flex w-(--radix-popover-trigger-width) min-w-64 max-w-[calc(100vw-1.5rem)] flex-col p-2'
            : 'w-auto max-w-[calc(100vw-1.5rem)] max-h-[min(36rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain custom-scrollbar p-3',
          popoverClassName,
        )}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
};

export type { PickerShellProps };
