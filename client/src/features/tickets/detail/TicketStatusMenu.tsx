import { ChevronRight, ChevronUp, MoreHorizontal } from 'lucide-react';
import { Dropdown } from '@/components/dropdown';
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
        <Dropdown
          title="Move to"
          items={rest.map((opt) => {
            const { icon, tone } = getStatusChipMeta(opt.value.toLowerCase() as StatusChipStatus);
            return { label: opt.label, icon, tone, onClick: () => onPick(opt.value) };
          })}
          trigger={(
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
          )}
        />
      )}
    </div>
  );
};
