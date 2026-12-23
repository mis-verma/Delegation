import { useState } from 'react';
import { ChevronDown, ChevronRight, Download, ListChecks, MoreVertical, UserPlus, type LucideIcon } from 'lucide-react';
import { Button, Modal } from '../../../../components';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { RoundIcon } from '../builder/BuilderSection';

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
            <DropdownMenuItem key={tool.key} onClick={tool.run} className="cursor-pointer items-center gap-3 py-2 pointer-coarse:min-h-11">
              <RoundIcon icon={tool.icon} tone={tool.tone} className="[&>svg]:text-white!" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-display font-semibold text-text">{tool.label}</span>
                <span className="t-meta text-text-muted">{tool.hint}</span>
              </span>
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
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] active:bg-surface-hover [-webkit-tap-highlight-color:transparent]"
          >
            <RoundIcon icon={tool.icon} tone={tool.tone} className="size-9" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="t-card font-display font-semibold text-text">{tool.label}</span>
              <span className="t-meta text-text-muted">{tool.hint}</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-text-light" aria-hidden />
          </button>
        ))}
      </Modal>
    </>
  );
};
