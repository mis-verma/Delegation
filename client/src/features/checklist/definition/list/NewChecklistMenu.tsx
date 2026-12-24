import { ChevronDown, FilePen, FileSpreadsheet, Plus } from 'lucide-react';
import { Button, Fab, type FabAction } from '../../../../components';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_ROW, MenuActionContent } from '@/components/dropdown/MenuActionContent';

interface NewChecklistMenuProps {
  onBlank: () => void;
  onFromSheet: () => void;
  onContinue: () => void;
  /** Checklists started in the builder and not saved yet. */
  unfinished: number;
}

/** Every way to make a checklist in one place: a split button on wide screens, the floating + with a sheet elsewhere. */
export const NewChecklistMenu = ({ onBlank, onFromSheet, onContinue, unfinished }: NewChecklistMenuProps) => {
  const ways: FabAction[] = [
    { key: 'blank', label: 'Start fresh', description: 'Build it step by step', icon: Plus, tone: 'bg-primary-600', onClick: onBlank },
    { key: 'sheet', label: 'From an Excel sheet', description: 'Many at once, one row per question', icon: FileSpreadsheet, tone: 'bg-success-strong', onClick: onFromSheet },
    ...(unfinished > 0 ? [{ key: 'continue', label: 'Continue an unfinished one', description: `${unfinished} started and not saved`, icon: FilePen, tone: 'bg-late', onClick: onContinue }] : []),
  ];

  return (
    <>
      <div className="hidden shrink-0 items-center md:flex">
        <Button size="sm" className="gap-1.5 rounded-r-none font-display font-semibold pointer-coarse:h-11" onClick={onBlank}>
          <Plus size={16} aria-hidden />
          New checklist
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" aria-label="Other ways to make a checklist" className="group rounded-l-none border-l border-white/25 px-2 pointer-coarse:h-11">
              <ChevronDown size={16} className="transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-72">
            {ways.map((way) => (
              <DropdownMenuItem key={way.key} onClick={way.onClick} className={MENU_ROW}>
                <MenuActionContent label={way.label} hint={way.description} icon={way.icon} tone={way.tone} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Fab aria-label="New checklist" sheetTitle="New checklist" actions={ways} />
    </>
  );
};
