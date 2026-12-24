import { useState } from 'react';
import { ChevronDown, Download, ListChecks, MoreVertical, UserPlus, type LucideIcon } from 'lucide-react';
import { Button, Modal } from '../../../../components';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_ROW, MenuActionContent, SHEET_ROW } from '@/components/dropdown/MenuActionContent';

interface ChecklistToolsMenuProps {
  onAssign: () => void;
  onExport: () => void;
  /** Left out when there is nothing to select. */
  onSelect?: () => void;
}

interface Tool { key: string; label: string; hint: string; icon: LucideIcon; tone: string; run: () => void }

/** What you do to checklists you already have: a dropdown from `sm` up, a bottom sheet on phones. */
export const ChecklistToolsMenu = ({ onAssign, onExport, onSelect }: ChecklistToolsMenuProps) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const tools: Tool[] = [
    { key: 'assign', label: 'Assign people and stores', hint: 'From an Excel sheet', icon: UserPlus, tone: 'bg-priority-critical', run: onAssign },
    { key: 'export', label: 'Export', hint: 'Excel, PDF or CSV', icon: Download, tone: 'bg-status-approve', run: onExport },
    ...(onSelect ? [{ key: 'select', label: 'Select to delete', hint: 'Pick several at once', icon: ListChecks, tone: 'bg-alert', run: onSelect }] : []),
  ];
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        aria-label="More tools"
        onClick={() => setSheetOpen(true)}
        className="size-11 shrink-0 rounded-xl border border-border bg-surface p-0 text-text-secondary hover:border-border-hover hover:text-text sm:hidden"
      >
        <MoreVertical size={18} aria-hidden />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="secondary" className="group gap-1 border border-border bg-surface font-display font-semibold max-sm:hidden pointer-coarse:h-11">
            Tools
            <ChevronDown size={16} className="text-text-muted transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="w-72">
          {tools.map((tool) => (
            <DropdownMenuItem key={tool.key} onClick={tool.run} className={MENU_ROW}>
              <MenuActionContent label={tool.label} hint={tool.hint} icon={tool.icon} tone={tool.tone} />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Modal open={sheetOpen} onClose={() => setSheetOpen(false)} title="Tools" size="sm" bodyClassName="flex flex-col gap-1 px-3 pb-4">
        {tools.map((tool) => (
          <button
            key={tool.key}
            type="button"
            onClick={() => { setSheetOpen(false); tool.run(); }}
            className={SHEET_ROW}
          >
            <MenuActionContent label={tool.label} hint={tool.hint} icon={tool.icon} tone={tool.tone} size="sheet" />
          </button>
        ))}
      </Modal>
    </>
  );
};
