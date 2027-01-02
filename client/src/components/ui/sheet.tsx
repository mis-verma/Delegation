import * as React from "react"
import * as SheetPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"

import { mergeRefs } from "@/lib/mergeRefs"
import { useExitGhost } from "@/lib/useExitGhost"
import { cn } from "@/lib/utils"
import { useCloseOnBack } from "@/lib/useCloseOnBack"

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  const { open, onOpenChange } = props
  useCloseOnBack(!!open && !!onOpenChange, () => onOpenChange?.(false), { enabled: true })
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  const exitRef = useExitGhost<HTMLDivElement>()
  // The portal hands its own ref down; spread after ours, it would replace it and the backdrop would vanish at once.
  const overlayRef = React.useMemo(() => mergeRefs(exitRef, ref), [exitRef, ref])
  return (
    <SheetPrimitive.Overlay
      ref={overlayRef}
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-60 bg-black/50",
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-300 data-[state=closed]:duration-220 data-[state=closed]:fill-mode-forwards",
        className,
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ref,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  const exitRef = useExitGhost<HTMLDivElement>()
  const contentRef = React.useMemo(() => mergeRefs(exitRef, ref), [exitRef, ref])
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={contentRef}
        data-slot="sheet-content"
        className={cn(
          "fixed z-60 flex flex-col bg-surface text-text shadow-2xl shadow-black/10 outline-none",
          "transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]",
          "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-300 data-[state=closed]:duration-220 data-[state=closed]:fill-mode-forwards",

          side === "right" &&
            "data-[state=closed]:slide-out-to-right-[calc(100%+1rem)] data-[state=open]:slide-in-from-right-[calc(100%+1rem)] top-[max(0.625rem,env(safe-area-inset-top))] right-2.5 bottom-[max(0.625rem,var(--safe-bottom))] w-[calc(100%-1.25rem)] rounded-3xl shadow-float dark:ring-1 dark:ring-border sm:max-w-md",
          side === "left" &&
            "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-0 left-0 h-full w-full sm:max-w-md border-r border-border",
          side === "top" &&
            "data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top inset-x-0 top-0 h-auto border-b border-border",
          side === "bottom" &&
            "data-[state=closed]:slide-out-to-bottom-[calc(100%+2.5rem)] data-[state=open]:slide-in-from-bottom-[calc(100%+2.5rem)] [--sheet-gap:0.625rem] inset-x-(--sheet-gap) bottom-[max(var(--sheet-gap),var(--safe-bottom))] h-auto rounded-3xl pb-6 shadow-float dark:ring-1 dark:ring-border",

          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            className={cn(
              "absolute top-4 right-4 flex items-center justify-center size-10 rounded-full text-text-muted z-10 cursor-pointer transition-all duration-200",
              "hover:text-text hover:bg-surface-hover",
              "outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40",
              "active:scale-[0.985] disabled:pointer-events-none"
            )}
          >
            <XIcon size={18} strokeWidth={2.5} />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 px-6 py-5 border-b border-border shrink-0", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col-reverse sm:flex-row items-center justify-end gap-3 px-6 py-5 border-t border-border shrink-0", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-xl font-bold text-text tracking-tight leading-tight pr-8", className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm font-medium text-text-muted leading-relaxed", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
