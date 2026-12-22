import { CalendarDays, CheckCheck, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, IconChip } from '../../components';
import { GROUP_LOOK } from './checklistQueueLayout';
import type { ChecklistSection } from './checklistSections';

interface ChecklistSectionHeaderProps {
  section: ChecklistSection;
  open: boolean;
  busy: boolean;
  onToggle: (key: string) => void;
  onApproveClean?: (section: ChecklistSection) => void;
}

const ISSUES = [
  { group: 'critical', tone: 'bg-danger', text: (n: number) => `${n} critical` },
  { group: 'attention', tone: 'bg-warning', text: (n: number) => `${n} to look at` },
] as const;

export const ChecklistSectionHeader = ({ section, open, busy, onToggle, onApproveClean }: ChecklistSectionHeaderProps) => {
  const { key, label, detail, rows, cleanIds, issues } = section;
  const found = ISSUES.filter(({ group }) => issues[group] > 0);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="min-w-0">
          <button
            type="button"
            onClick={() => onToggle(key)}
            aria-expanded={open}
            className="flex min-h-9 pointer-coarse:min-h-11 min-w-0 items-center gap-2 rounded-lg pr-1 text-left cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-surface text-text">
              <CalendarDays size={16} strokeWidth={2.25} />
            </span>
            <span className="t-card font-display font-bold leading-tight text-text">{label}</span>
            <span className="shrink-0 t-meta font-display font-medium text-text-muted">{detail}</span>
            <span className="shrink-0 rounded-full bg-border/50 px-2 py-0.5 t-meta font-display font-semibold tabular-nums text-text-secondary">
              {rows.length}<span className="sr-only"> waiting</span>
            </span>
            <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 text-text-muted transition-transform duration-200 ease-out', open && 'rotate-180')} />
          </button>
        </h3>
        {found.length > 0 && (
          <div className="flex items-center gap-1.5">
            {found.map(({ group, tone, text }) => (
              <IconChip key={group} icon={GROUP_LOOK[group].icon} tone={tone} label={text(issues[group])} />
            ))}
          </div>
        )}
      </div>
      {onApproveClean && cleanIds.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          className="border-success/40 text-success hover:bg-success/10 hover:border-success/60 hover:text-success max-sm:w-full"
          disabled={busy}
          onClick={() => onApproveClean(section)}
        >
          <CheckCheck size={14} aria-hidden />
          Approve {cleanIds.length} with no issues
        </Button>
      )}
    </div>
  );
};
