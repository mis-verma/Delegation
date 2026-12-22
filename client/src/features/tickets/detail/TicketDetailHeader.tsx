import { Trash2, Loader2, X, MoreHorizontal, Pencil, History } from 'lucide-react';
import { SheetHeader, SheetDescription, SheetTitle, SheetClose } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { IconChip, StatusChip, type StatusChipStatus } from '../../../components';
import { getStatusChipMeta } from '../../../components/statusChip';
import { formatDayMonthYear } from '../../../lib/dateFormat';
import { CodeChip } from '../../../components/codeChip';
import { DETAIL_HEADER_CLASS, DETAIL_ICON_BUTTON_CLASS, DETAIL_MENU_ITEM_CLASS } from '../../../components/detailLayout';
import { cn } from '@/lib/utils';
import { ticketCode } from '../ticketDisplay';
import type { Ticket } from '../../../api/ticket';

interface TicketDetailHeaderProps {
  ticket: Ticket;
  statusLabel: string;
  raisedByName?: string | null;
  onEdit?: () => void;
  onShowActivity: () => void;
  onDelete?: () => void;
  isDeleting?: boolean;
}

export const TicketDetailHeader = ({ ticket, statusLabel, raisedByName, onEdit, onShowActivity, onDelete, isDeleting = false }: TicketDetailHeaderProps) => (
  <SheetHeader className={DETAIL_HEADER_CLASS}>
    <div className="flex items-center gap-2">
      <div className="flex flex-1 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        <CodeChip code={ticketCode(ticket.id)} noun="ticket" />
        {ticket.status === 'IN_PROGRESS' && !ticket.declinedAt
          ? <IconChip icon={getStatusChipMeta('in_progress').icon} tone="bg-info" label={statusLabel} />
          : <StatusChip status={(ticket.declinedAt ? 'declined' : ticket.status.toLowerCase()) as StatusChipStatus} label={statusLabel} />}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={onShowActivity} aria-label="Activity log" title="Activity log" className={cn(DETAIL_ICON_BUTTON_CLASS, 'max-sm:hidden')}>
          <History size={16} strokeWidth={2.25} />
        </button>
        {onEdit && (
          <button type="button" onClick={onEdit} aria-label="Edit title and details" title="Edit title and details" className={DETAIL_ICON_BUTTON_CLASS}>
            <Pencil size={16} strokeWidth={2.25} />
          </button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" disabled={isDeleting} aria-label="More actions" title="More actions" className={DETAIL_ICON_BUTTON_CLASS}>
              {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={18} strokeWidth={2.5} />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 p-1.5 rounded-xl">
            {onEdit && (
              <DropdownMenuItem onClick={onEdit} className={DETAIL_MENU_ITEM_CLASS}>
                <Pencil size={16} className="text-text-muted" />
                Edit title and details
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onShowActivity} className={DETAIL_MENU_ITEM_CLASS}>
              <History size={16} className="text-text-muted" />
              Activity and change log
            </DropdownMenuItem>
            {onDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onDelete} className={`${DETAIL_MENU_ITEM_CLASS} text-danger focus:text-danger`}>
                  <Trash2 size={15} className="text-danger" />
                  Delete ticket
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <SheetClose className={DETAIL_ICON_BUTTON_CLASS}>
          <X size={18} strokeWidth={2.5} />
          <span className="sr-only">Close</span>
        </SheetClose>
      </div>
    </div>

    <SheetTitle className="sr-only">{ticket.title}</SheetTitle>
    <SheetDescription className="sr-only">
      {raisedByName ? `Sent by ${raisedByName}, ${formatDayMonthYear(new Date(ticket.createdAt))}` : `Sent ${formatDayMonthYear(new Date(ticket.createdAt))}`}
    </SheetDescription>
  </SheetHeader>
);
