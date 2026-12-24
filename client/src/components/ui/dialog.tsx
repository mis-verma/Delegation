import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"

import { mergeRefs } from "@/lib/mergeRefs"
import { useExitGhost } from "@/lib/useExitGhost"
import { cn } from "@/lib/utils"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  const exitRef = useExitGhost<HTMLDivElement>()
  return (
    <DialogPrimitive.Overlay
      ref={exitRef}
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-[70] bg-black/50",
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:fill-mode-forwards data-[state=open]:duration-350 data-[state=closed]:duration-250 sm:data-[state=open]:duration-250 sm:data-[state=closed]:duration-180",
        className,
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  overlayClassName,
  ref,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  overlayClassName?: string
  ref?: React.Ref<HTMLDivElement>
}) {
  const exitRef = useExitGhost<HTMLDivElement>()
  const contentRef = React.useMemo(() => mergeRefs(exitRef, ref), [exitRef, ref])
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Content
        ref={contentRef}
        data-slot="dialog-content"
        className={cn(
          "fixed z-[70] grid w-full gap-5 bg-surface text-text p-6 sm:p-7 border border-border outline-none max-h-[90dvh] overflow-y-auto no-scrollbar",
          "data-[state=open]:animate-in data-[state=closed]:animate-out ease-[cubic-bezier(0.32,0.72,0,1)] data-[state=closed]:fill-mode-forwards",
          // A sheet travels its whole height on a phone, so it stays solid and takes longer than the small zoom and fade on a wide screen.
          "data-[state=open]:duration-350 data-[state=closed]:duration-250 sm:data-[state=open]:duration-250 sm:data-[state=closed]:duration-180",
          
          "bottom-0 left-0 right-0 top-auto max-w-full translate-x-0 translate-y-0 rounded-t-2xl rounded-b-none pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          "data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-bottom-full data-[state=open]:slide-in-from-bottom-full",
          
          "sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-2xl sm:pb-7",
          "sm:data-[state=closed]:fade-out-0 sm:data-[state=open]:fade-in-0 sm:data-[state=closed]:zoom-out-97 sm:data-[state=open]:zoom-in-97 sm:data-[state=closed]:slide-out-to-bottom-4 sm:data-[state=open]:slide-in-from-bottom-4",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className={cn(
              "absolute top-4 right-4 flex items-center justify-center size-10 rounded-full text-text-muted z-10 cursor-pointer transition-colors duration-150",
              "hover:text-text hover:bg-surface-hover",
              "outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40",
              "active:scale-90 disabled:pointer-events-none"
            )}
          >
            <XIcon size={18} strokeWidth={2.5} />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-3 sm:flex-row sm:justify-end mt-2",
        className,
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("t-section font-display font-semibold text-text", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-text-muted leading-relaxed", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}