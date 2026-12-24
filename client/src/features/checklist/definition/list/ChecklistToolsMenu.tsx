import { ChevronDown, Download, ListChecks, MoreVertical, UserPlus } from 'lucide-react';
import { Button } from '../../../../components';
import { Dropdown } from '@/components/dropdown';

interface ChecklistToolsMenuProps {
  onAssign: () => void;
  onExport: () => void;
  /** Left out when there is nothing to select. */
  onSelect?: () => void;
}

/** What you do to checklists you already have. */
export const ChecklistToolsMenu = ({ onAssign, onExport, onSelect }: ChecklistToolsMenuProps) => (
  <Dropdown
    title="Tools"
    items={[
      { label: 'Assign people and stores', hint: 'From an Excel sheet', icon: UserPlus, tone: 'bg-priority-critical', onClick: onAssign },
      { label: 'Export', hint: 'Excel, PDF or CSV', icon: Download, tone: 'bg-status-approve', onClick: onExport },
      ...(onSelect ? [{ label: 'Select to delete', hint: 'Pick several at once', icon: ListChecks, tone: 'bg-alert', onClick: onSelect }] : []),
    ]}
    trigger={(
      <Button size="sm" variant="secondary" aria-label="More tools" className="group shrink-0 gap-1 border border-border bg-surface font-display font-semibold max-sm:size-11 max-sm:rounded-xl max-sm:p-0 max-sm:text-text-secondary pointer-coarse:h-11">
        <MoreVertical size={18} className="sm:hidden" aria-hidden />
        <span className="max-sm:hidden">Tools</span>
        <ChevronDown size={16} className="text-text-muted transition-transform duration-150 ease-out group-data-[state=open]:rotate-180 max-sm:hidden" aria-hidden />
      </Button>
    )}
  />
);
