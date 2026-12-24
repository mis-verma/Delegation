import { useCallback, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useCloseOnBack } from '../../lib/useCloseOnBack';
import { cn } from '@/lib/utils';
import { SheetGrabHandle } from '../sheetGrabHandle';
import { SHEET_MOTION } from '../ui/floating';
import { usePopupPlace, type PopupAlign } from './usePopupPlace';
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
  align?: PopupAlign;
  /** For a list of options: it opens under its field at the field's width, keeps to one height, and scrolls inside itself. */
  list?: boolean;
  /** How tall a list may get beside its field, when not the usual six rows. */
  listHeight?: number;
  children: ReactNode;
}

export const PickerShell = ({
  open, onOpenChange, trigger, triggerAside, wrapperClassName, bare = false, title, sheetFooter, popoverClassName, align = 'start', list = false, listHeight, children,
}: PickerShellProps) => {
  const sheet = useMediaQuery(PICKER_SHEET_QUERY);
  useCloseOnBack(open && sheet, () => onOpenChange(false));
  const bodyRef = useRef<HTMLDivElement>(null);
  const { fieldRef, popupRef, attach, place, maxHeight } = usePopupPlace({ enabled: !sheet, open, align, list, maxHeight: listHeight });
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
          overlayClassName={SHEET_MOTION}
          className={cn(
            'p-0 sm:p-0 pb-0 sm:pb-0 gap-0 flex flex-col rounded-t-2xl max-h-[92dvh] overflow-hidden sm:w-fit sm:min-w-96 sm:max-w-[calc(100vw-1.5rem)]',
            SHEET_MOTION,
            list && 'max-sm:max-h-[62dvh]',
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
        ref={attach}
        data-list-popup={list ? '' : undefined}
        side={place?.side ?? 'bottom'}
        align={place?.align ?? 'start'}
        alignOffset={place?.alignOffset ?? 0}
        avoidCollisions={false}
        style={{ maxHeight: place?.maxHeight ?? maxHeight }}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          focusFirstControl(popupRef.current);
        }}
        className={cn(
          list
            ? 'flex w-(--radix-popover-trigger-width) min-w-64 max-w-[calc(100vw-1.5rem)] flex-col p-2'
            : 'w-auto max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain custom-scrollbar p-3',
          popoverClassName,
        )}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
};

export type { PickerShellProps };
