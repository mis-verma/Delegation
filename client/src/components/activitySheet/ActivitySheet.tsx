import { Lock, X } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetClose } from '@/components/ui/sheet';
import { ActivityFeed, FullChangeLog } from '../activityTimeline';

interface ActivitySheetProps {
  entityType: 'Ticket' | 'Task';
  entityId: string;
  code: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ActivitySheet = ({ entityType, entityId, code, open, onOpenChange }: ActivitySheetProps) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent showCloseButton={false} className="w-full sm:max-w-[560px] p-0 flex flex-col h-full overflow-hidden font-sans shadow-none">
      <SheetHeader className="flex-row items-center gap-2 border-b border-border/60 pl-4 pr-2 py-2.5 sm:pl-6 sm:pr-4 sm:py-3 text-left">
        <div className="flex min-w-0 flex-1 flex-col">
          <SheetTitle className="t-card font-display font-semibold text-text">Activity log</SheetTitle>
          <SheetDescription className="t-meta font-mono font-bold text-text-muted">{code}</SheetDescription>
        </div>
        <SheetClose className="relative flex items-center justify-center size-8 sm:size-9 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 after:absolute after:-inset-1.5 sm:after:hidden">
          <X size={18} strokeWidth={2.5} />
          <span className="sr-only">Close</span>
        </SheetClose>
      </SheetHeader>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 custom-scrollbar">
        {open && (
          <div className="flex flex-col gap-4">
            <p className="flex items-start gap-2 rounded-xl border border-border/60 bg-surface-hover/40 px-3 py-2 t-meta font-display font-medium leading-snug text-text-secondary">
              <Lock size={14} strokeWidth={2.25} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
              <span>Read-only record, newest first. Every change shows who made it and when. Entries cannot be edited here. Older entries are cleared after the retention period.</span>
            </p>
            <ActivityFeed entityType={entityType} entityId={entityId} />
            <FullChangeLog entityType={entityType} entityId={entityId} />
          </div>
        )}
      </div>
    </SheetContent>
  </Sheet>
);
