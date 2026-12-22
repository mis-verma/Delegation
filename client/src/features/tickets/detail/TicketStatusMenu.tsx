import { ChevronRight, ChevronUp, MoreHorizontal } from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { Button } from '../../../components';
import { getStatusChipMeta, type StatusChipStatus } from '../../../components/statusChip';
import type { TicketStatus } from '../../../api/ticket';
import { HAND_IN_LABEL } from './detailConstants';

export interface TicketStatusOption {
  value: TicketStatus;
  label: string;
}

interface TicketStatusMenuProps {
  options: TicketStatusOption[];
  current: TicketStatus;
  onPick: (status: TicketStatus) => void;
  isBusy?: boolean;
}

const NEXT_STEP: Partial<Record<TicketStatus, TicketStatusOption>> = {
  OPEN: { value: 'IN_PROGRESS', label: 'Start work' },
  IN_PROGRESS: { value: 'PENDING_APPROVAL', label: HAND_IN_LABEL },
  ON_HOLD: { value: 'IN_PROGRESS', label: 'Resume' },
};

export const TicketStatusMenu = ({ options, current, onPick, isBusy = false }: TicketStatusMenuProps) => {
  const next = NEXT_STEP[current];
  const primary = next && options.some(o => o.value === next.value) ? next : null;
  const rest = options.filter(o => o.value !== primary?.value);

  return (
    <div className="flex items-center gap-2 w-full sm:w-auto">
      {primary && (
        <Button
          variant="primary"
          size="sm"
          isLoading={isBusy}
          disabled={isBusy}
          onClick={() => onPick(primary.value)}
          className="max-sm:flex-1 max-sm:min-w-0 font-display"
        >
          {!isBusy && <ChevronRight size={16} className="shrink-0" aria-hidden />}
          <span className="truncate">{primary.label}</span>
        </Button>
      )}
      {rest.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              aria-label={primary ? 'More status actions' : undefined}
              disabled={isBusy}
              isLoading={!primary && isBusy}
              className={`font-display ${primary ? 'shrink-0 px-2.5 pointer-coarse:min-w-11' : 'max-sm:flex-1'}`}
            >
              {primary ? <MoreHorizontal size={16} aria-hidden /> : <>Change status<ChevronUp size={16} className="opacity-70" aria-hidden /></>}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="end"
            sideOffset={8}
            collisionPadding={16}
            className="w-56 p-1.5 rounded-xl pointer-events-auto overscroll-contain"
          >
            <DropdownMenuLabel className="t-meta font-medium text-text-muted">Move to</DropdownMenuLabel>
            {rest.map((opt) => {
              const meta = getStatusChipMeta(opt.value.toLowerCase() as StatusChipStatus);
              const Icon = meta.icon;
              return (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => onPick(opt.value)}
                  className="gap-2 min-h-11 sm:min-h-9 py-2 text-sm font-medium cursor-pointer"
                >
                  <span className={`flex items-center justify-center size-6 rounded-full text-white shrink-0 ${meta.tone}`}>
                    <Icon strokeWidth={2.5} className="size-3.5 text-white!" />
                  </span>
                  {opt.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};
