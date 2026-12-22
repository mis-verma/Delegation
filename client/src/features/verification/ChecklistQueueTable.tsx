import { memo, type ReactNode } from 'react';
import { Check, CornerUpLeft, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TD_CLASS } from '../../components/dataTable';
import { complianceToneClass } from '../checklist/checklistDisplay';
import { stageLabel } from '../checklist/approvalStage';
import { formatDateTime } from '../checklist/checklistDisplay';
import { GROUP_LOOK } from './checklistQueueLayout';
import type { ChecklistSection } from './checklistSections';
import { formatWaiting, groupOf, type ChecklistRow } from './verificationModel';
import { useSharedNow } from '../../lib/useSharedNow';

// Gutter (0) + Checklist (1) stay frozen; everything else scrolls under them. "Submitted by" has no
// width on purpose: it takes the spare room, so the fixed columns keep the exact rem widths the sticky
// offsets below are measured against.
const COL_WIDTHS = ['0.375rem', '16rem', '12rem', undefined, '6.5rem', '6.5rem', '11.5rem', '9.5rem'] as const;
const STICKY_LEFT = [0, 0.375] as const;
const STICKY_CELL = 'sticky z-10 bg-surface transition-colors group-hover:bg-surface-hover';
const CELL_TIGHT = 'py-1.5 pointer-coarse:py-2 border-t border-border/60';

interface ChecklistQueueTableProps {
  sections: ChecklistSection[];
  collapsed: ReadonlySet<string>;
  renderHeader: (section: ChecklistSection) => ReactNode;
  activeId: string | null;
  showDepartment?: boolean;
  onOpen: (id: string) => void;
  onApprove: (id: string) => void;
  onSendBack: (id: string) => void;
}

const TableRow = memo(function TableRow({
  row, active, showDepartment, showDate, onOpen, onApprove, onSendBack,
}: { row: ChecklistRow; active: boolean; showDepartment: boolean; showDate: boolean; onOpen: (id: string) => void; onApprove: (id: string) => void; onSendBack: (id: string) => void }) {
  const now = useSharedNow();
  const { id, instance, risk } = row;
  const group = groupOf(row);
  const look = GROUP_LOOK[group];
  const percent = risk.compliance ?? 100;
  const waiting = formatWaiting(row.waitingSince, now);
  const stage = stageLabel(instance);
  const submitted = instance.submittedAt
    ? `${instance.submittedByName ?? 'Submitted'}${stage ? ` · ${stage}` : ''}`
    : 'Not submitted yet';

  return (
    <tr className={cn('group cursor-pointer', look.tint)} onClick={() => onOpen(id)}>
      <td style={{ left: `${STICKY_LEFT[0]}rem` }} className={cn(STICKY_CELL, 'border-t border-border/60 p-0')}>
        <span className={cn('block h-full w-full', look.accentBar)} aria-hidden="true" />
      </td>
      <th scope="row" style={{ left: `${STICKY_LEFT[1]}rem` }} className={cn(TD_CLASS, CELL_TIGHT, STICKY_CELL, 'font-normal text-left align-middle')}>
        <span title={instance.title} className={cn('block t-card font-display leading-snug truncate text-nowrap!', active ? 'font-bold' : 'font-semibold', 'text-text')}>{instance.title}</span>
        {showDate && <span className="block t-meta font-display text-text-muted">{row.periodText}</span>}
      </th>
      <td className={cn(TD_CLASS, CELL_TIGHT, 'border-l border-border/40')}>
        <span className="flex min-w-0 items-center gap-1 t-meta text-text-muted" title={[row.storeName, showDepartment ? row.deptName : null].filter(Boolean).join(' · ')}>
          {row.storeName && <Store size={12} aria-hidden className="shrink-0" />}
          <span className="truncate">{[row.storeName, showDepartment ? row.deptName : null].filter(Boolean).join(' · ')}</span>
        </span>
      </td>
      <td className={cn(TD_CLASS, CELL_TIGHT, 'border-l border-border/40 truncate')} title={instance.submittedAt ? formatDateTime(instance.submittedAt) : undefined}>
        {submitted}
      </td>
      <td className={cn(TD_CLASS, CELL_TIGHT, 'border-l border-border/40 whitespace-nowrap tabular-nums', (now - row.waitingSince) / 86_400_000 >= 3 && 'text-warning font-semibold')}>
        {waiting}
      </td>
      <td className={cn(TD_CLASS, CELL_TIGHT, 'border-l border-border/40 tabular-nums font-display font-bold', complianceToneClass(percent))}>
        {percent}%
      </td>
      <td className={cn(TD_CLASS, CELL_TIGHT, 'border-l border-border/40')}>
        <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap t-meta font-display font-semibold', look.text)}>
          <look.icon size={14} aria-hidden />
          {look.label}
        </span>
      </td>
      <td className={cn(TD_CLASS, CELL_TIGHT, 'border-l border-border/40 text-right')} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1.5">
          <Button size="sm" variant="outline" aria-label={`Send back ${instance.title}`} title="Send back" className="border-danger/30 text-danger hover:bg-danger/10 hover:border-danger/50 hover:text-danger" onClick={() => onSendBack(id)}>
            <CornerUpLeft size={14} aria-hidden />
          </Button>
          <Button size="sm" className="bg-success-strong text-white hover:bg-success-strong/90 hover:text-white" onClick={() => onApprove(id)}>
            <Check size={14} aria-hidden />
            Approve
          </Button>
        </div>
      </td>
    </tr>
  );
});

export const ChecklistQueueTable = memo(function ChecklistQueueTable({
  sections, collapsed, renderHeader, activeId, showDepartment = true, onOpen, onApprove, onSendBack,
}: ChecklistQueueTableProps) {
  return (
    <div className={cn(TABLE_FRAME_CLASS, 'max-h-[min(70svh,40rem)]')}>
      <table className="w-full min-w-[74.5rem] table-fixed border-separate border-spacing-0 text-left">
        <caption className="sr-only">Checklists waiting for approval</caption>
        <colgroup>
          {COL_WIDTHS.map((w, i) => <col key={i} style={w ? { width: w } : undefined} />)}
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            <th scope="col" style={{ left: `${STICKY_LEFT[0]}rem` }} className={cn(TH_CLASS, 'sticky z-30 p-0')}><span className="sr-only">Status</span></th>
            <th scope="col" style={{ left: `${STICKY_LEFT[1]}rem` }} className={cn(TH_CLASS, 'sticky z-30')}>Checklist</th>
            <th scope="col" className={cn(TH_CLASS, 'border-l border-primary-700/40')}>Store / dept</th>
            <th scope="col" className={cn(TH_CLASS, 'border-l border-primary-700/40')}>Submitted by</th>
            <th scope="col" className={cn(TH_CLASS, 'border-l border-primary-700/40')}>Waiting</th>
            <th scope="col" className={cn(TH_CLASS, 'border-l border-primary-700/40')}>Compliance</th>
            <th scope="col" className={cn(TH_CLASS, 'border-l border-primary-700/40')}>Status</th>
            <th scope="col" className={cn(TH_CLASS, 'border-l border-primary-700/40 text-right')}>Actions</th>
          </tr>
        </thead>
        {sections.map((section) => (
          <tbody key={section.key}>
            <tr>
              <th scope="rowgroup" colSpan={COL_WIDTHS.length} className="border-t border-border/60 bg-surface-hover p-0 text-left font-normal">
                <div className="sticky left-0 w-fit px-3 py-1.5">{renderHeader(section)}</div>
              </th>
            </tr>
            {!collapsed.has(section.key) && section.rows.map((row) => (
              <TableRow
                key={row.id}
                row={row}
                active={row.id === activeId}
                showDepartment={showDepartment}
                showDate={row.multiDay}
                onOpen={onOpen}
                onApprove={onApprove}
                onSendBack={onSendBack}
              />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
});
