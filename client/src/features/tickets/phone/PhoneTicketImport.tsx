import { useState } from 'react';
import { Check, ChevronRight, Download, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Modal, PriorityChip } from '../../../components';
import { useConfirm } from '../../../components/confirmDialog';
import { ImportCheck, ImportDropzone, ImportIssue, ImportPickBar, ImportSteps } from '../../../components/importDialog';
import { NOTE_FIELD_CLASS } from '../../../components/textarea';
import type { Priority } from '../../../api/ticket';
import { formatDayMonth } from '../../../lib/dateFormat';
import { useSharedNow } from '../../../lib/useSharedNow';
import { PhoneEmpty } from '../../tasks/phone/PhoneEmpty';
import { PhonePage } from '../../tasks/phone/PhonePage';
import { PhoneDueRow } from '../../tasks/phone/form/PhoneDueRow';
import { PhonePickRow } from '../../tasks/phone/form/PhonePickRow';
import { PhoneTextField } from '../../tasks/phone/form/PhoneTextField';
import { guessedFields, isTatBad, rowProblem, type TicketReviewRow } from '../bulkImport/ticketImportRows';
import type { TicketImport } from '../bulkImport/useTicketImport';
import { PRIORITY_CONFIG } from '../ticketDisplay';
import { RowGroup } from '../../../components/form';
import { ROW_GROUP_CLASS } from '../../../components/form';
import { CARD_CLASS } from '@/components/card';

const STEPS = ['Choose file', 'Check'];
const HOUR_MS = 3_600_000;

const COLUMNS: readonly { name: string; help: string }[] = [
  { name: 'Title', help: 'Needed. One ticket per row' },
  { name: 'Description', help: 'Needed. What is wrong' },
  { name: 'Category or team', help: 'One of them is needed' },
  { name: 'Person, Store', help: 'Optional' },
  { name: 'Priority, Due date, Labels', help: 'Optional' },
];

const PRIORITIES = (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((value) => ({ value, label: PRIORITY_CONFIG[value].label }));

const dueOf = (row: TicketReviewRow, now: number) => (row.tatHours.trim() && !isTatBad(row) ? new Date(now + Number(row.tatHours) * HOUR_MS) : null);

const labelIn = (options: { value: string; label: string }[], id: string) => options.find((o) => o.value === id)?.label;

interface RowProps {
  row: TicketReviewRow;
  work: TicketImport;
  now: number;
  onOpen: () => void;
}

const ImportRow = ({ row, work, now, onOpen }: RowProps) => {
  const { options, needsSubcategory, updateRow } = work;
  const problem = row.excluded ? null : rowProblem(row, needsSubcategory);
  const guessed = row.excluded || problem ? [] : guessedFields(row);
  const due = dueOf(row, now);
  const place = [labelIn(options.category, row.categoryId), labelIn(options.department, row.departmentId)].filter(Boolean).join(', ');
  const urgent = row.priority === 'HIGH' || row.priority === 'CRITICAL';
  const facts = [
    place || `${PRIORITY_CONFIG[row.priority].label} priority`,
    labelIn(options.assignee, row.assigneeId),
    due ? formatDayMonth(due) : !row.assigneeId && 'Usual time',
  ].filter(Boolean).join(' · ');
  const name = row.title.trim() || `Row ${row.rowIndex}`;
  return (
    <li className={cn('flex items-stretch transition-opacity duration-150', row.excluded && 'opacity-55')}>
      <label className="relative flex w-10 shrink-0 cursor-pointer items-start pt-3">
        <ImportCheck checked={!row.excluded} onChange={(picked) => updateRow(row.rowIndex, { excluded: !picked })} />
        <span className="sr-only">Create {name}</span>
      </label>
      <button
        type="button"
        onClick={onOpen}
        disabled={row.excluded}
        aria-label={`Change ${name}`}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pr-3 text-left outline-none transition-colors duration-150 ease-out active:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 disabled:cursor-not-allowed [-webkit-tap-highlight-color:transparent]"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 break-words t-card font-display font-semibold text-text">{name}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 t-meta text-text-muted">
            <span className="min-w-0 break-words">{facts}</span>
            {urgent && <PriorityChip meta={PRIORITY_CONFIG[row.priority]} className="h-5 font-medium" />}
          </span>
          {problem && <ImportIssue tone="fix">{problem}</ImportIssue>}
          {guessed.length > 0 && <ImportIssue tone="check">Check the {guessed.join(' and the ')}</ImportIssue>}
          {!row.excluded && row.unmatchedLabelNames.length > 0 && <ImportIssue tone="check">No label called {row.unmatchedLabelNames.join(', ')}</ImportIssue>}
        </span>
        {!row.excluded && <ChevronRight size={16} className="shrink-0 text-text-light" aria-hidden="true" />}
      </button>
    </li>
  );
};

/** Change one row of the file before it becomes a ticket. */
const FixRowSheet = ({ row, work, now, onClose }: { row: TicketReviewRow; work: TicketImport; now: number; onClose: () => void }) => {
  const { options, needsSubcategory, updateRow } = work;
  const problem = rowProblem(row, needsSubcategory);
  const problems = options.subcategory.get(row.categoryId);
  const set = (patch: Partial<TicketReviewRow>) => updateRow(row.rowIndex, patch);
  return (
    <Modal
      open
      onClose={onClose}
      title={row.raw.title.trim() || `Row ${row.rowIndex}`}
      description={`Row ${row.rowIndex}. ${problem ?? 'Ready to create'}.`}
    >
      <div className={cn(ROW_GROUP_CLASS, '*:pr-4')}>
        {!row.raw.title.trim() && <PhoneTextField label="Title" isTitle value={row.title} maxLength={200} placeholder="What is wrong?" onChange={(e) => set({ title: e.target.value })} />}
        {!row.raw.description?.trim() && <PhoneTextField label="Description" value={row.description} placeholder="Say a little more" onChange={(e) => set({ description: e.target.value })} />}
        <PhonePickRow
          label="Category"
          title="What is it about?"
          options={options.category}
          selected={row.categoryId ? [row.categoryId] : []}
          noneLabel="No category"
          searchPlaceholder="Search categories"
          onChange={([id = '']) => set({ categoryId: id, categoryConfidence: 'exact', subcategoryId: '', subcategoryConfidence: 'none', ...(id ? {} : { raw: { ...row.raw, categoryName: undefined } }) })}
        />
        {problems && (
          <PhonePickRow
            label="Problem"
            title="Which problem?"
            options={problems}
            selected={row.subcategoryId ? [row.subcategoryId] : []}
            onChange={([id = '']) => set({ subcategoryId: id, subcategoryConfidence: 'exact' })}
          />
        )}
        <PhonePickRow
          label="Team"
          title="Which team?"
          options={options.department}
          selected={row.departmentId ? [row.departmentId] : []}
          noneLabel="No team"
          searchPlaceholder="Search teams"
          onChange={([id = '']) => set({ departmentId: id, departmentConfidence: 'exact', ...(id ? {} : { raw: { ...row.raw, departmentName: undefined } }) })}
        />
        <PhonePickRow
          label="Person"
          title="Who should do it?"
          options={options.assignee}
          selected={row.assigneeId ? [row.assigneeId] : []}
          noneLabel="Anyone"
          placeholder="Anyone"
          searchPlaceholder="Search people"
          onChange={([id = '']) => set({ assigneeId: id, assigneeConfidence: 'exact', ...(id ? {} : { raw: { ...row.raw, assigneeName: undefined } }) })}
        />
        <PhonePickRow
          label="Store"
          title="Which store?"
          options={options.store}
          selected={row.storeId ? [row.storeId] : []}
          noneLabel="No store"
          placeholder="None"
          searchPlaceholder="Search stores"
          onChange={([id = '']) => set({ storeId: id, storeConfidence: 'exact', ...(id ? {} : { raw: { ...row.raw, storeName: undefined } }) })}
        />
        <PhonePickRow
          label="Priority"
          title="How urgent is it?"
          options={PRIORITIES}
          selected={[row.priority]}
          onChange={([priority]) => { if (priority) set({ priority: priority as Priority }); }}
        />
        <PhoneDueRow
          value={dueOf(row, now)}
          minDate={new Date(now)}
          placeholder="Usual time"
          onChange={(due) => set({ tatHours: due ? String(Math.max(0.1, Math.round((due.getTime() - now) / HOUR_MS * 10) / 10)) : '', tatHoursInvalid: false })}
        />
      </div>
    </Modal>
  );
};

/** Many tickets from one file on a phone: choose it, check the rows, create them. */
export const PhoneTicketImport = ({ work, onClose }: { work: TicketImport; onClose: () => void }) => {
  const { lists, rows, summary, pasted, setPasted, pastedFile, includedRows, unresolvedCount } = work;
  const confirm = useConfirm();
  const now = useSharedNow();
  const [pasting, setPasting] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const openRow = rows.find((r) => r.rowIndex === openIndex);

  const leave = async () => {
    if (work.isPublishing) return;
    const ok = !lists || !!summary || await confirm({
      title: 'Discard changes?',
      description: 'None of these tickets will be created.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep checking',
      variant: 'danger',
    });
    if (ok) onClose();
  };

  const page = { title: 'Add from a file', description: 'Upload an Excel or CSV file. You check every row before any ticket is created.', leave: 'close', onLeave: () => void leave() } as const;

  if (summary) {
    const made = summary.created;
    return (
      <PhonePage {...page} footer={<Button size="lg" className="w-full font-display" onClick={onClose}>See the tickets</Button>}>
        <PhoneEmpty
          icon={made > 0 ? Check : X}
          tone={made > 0 ? 'done' : 'calm'}
          title={made > 0 ? `${made} ${made === 1 ? 'ticket' : 'tickets'} created` : 'No tickets were created'}
          text={made === 0 ? 'See what went wrong below.' : made === 1 ? 'It is in your list now.' : 'They are in your list now.'}
        />
        {summary.failed.length > 0 && (
          <section role="alert" aria-label="Rows that were not created" className="flex flex-col gap-1.5">
            <h2 className="px-1 t-meta font-display font-semibold text-alert dark:text-danger">{summary.failed.length} not created</h2>
            <RowGroup>
              {summary.failed.map((f) => (
                <div key={f.rowIndex} className="flex flex-col gap-0.5 py-2.5 pr-4 text-sm">
                  <span className="font-semibold text-text">{rows.find((r) => r.rowIndex === f.rowIndex)?.title || `Row ${f.rowIndex}`}</span>
                  <span className="t-meta text-text-muted">{f.message}</span>
                </div>
              ))}
            </RowGroup>
          </section>
        )}
      </PhonePage>
    );
  }

  if (lists) {
    return (
      <PhonePage
        {...page}
        footer={(
          <div className="flex w-full flex-col gap-2">
            {!work.canPublish && (
              <p className="t-meta font-semibold text-alert dark:text-danger" aria-live="polite">
                {includedRows.length === 0 ? 'Pick at least one row' : `Fix ${unresolvedCount} ${unresolvedCount === 1 ? 'row' : 'rows'} to continue`}
              </p>
            )}
            <div className="flex gap-2">
              <Button size="lg" variant="outline" className="shrink-0 px-4 font-display" disabled={work.isPublishing} onClick={work.changeFile}>Change file</Button>
              <Button size="lg" className="min-w-0 flex-1 font-display" disabled={!work.canPublish} isLoading={work.isPublishing} onClick={work.publish}>{work.createLabel}</Button>
            </div>
          </div>
        )}
      >
        <div className="px-1 pt-1"><ImportSteps steps={STEPS} current={1} allNames /></div>
        <div className="px-1">
          <ImportPickBar picked={includedRows.length} total={rows.length} issue={unresolvedCount > 0 ? { tone: 'fix', text: `${unresolvedCount} to fix` } : null} onPickAll={work.pickAll} />
        </div>
        <ul aria-label="Tickets in your file" className={cn(CARD_CLASS, 'flex flex-col divide-y divide-border/50 overflow-clip pl-4 empty:hidden')}>
          {rows.map((row) => <ImportRow key={row.rowIndex} row={row} work={work} now={now} onOpen={() => setOpenIndex(row.rowIndex)} />)}
        </ul>
        {openRow && <FixRowSheet row={openRow} work={work} now={now} onClose={() => setOpenIndex(null)} />}
      </PhonePage>
    );
  }

  return (
    <PhonePage
      {...page}
      footer={(
        <Button size="lg" variant="outline" className="w-full font-display" onClick={work.downloadTemplate} isLoading={work.downloading}>
          {!work.downloading && <Download aria-hidden="true" />}
          Download template
        </Button>
      )}
    >
      <div className="px-1 pt-1"><ImportSteps steps={STEPS} current={0} allNames /></div>
      <ImportDropzone onFile={work.readFile} reading={work.isReading} className={cn(CARD_CLASS, 'py-9')} />
      {pasting ? (
        <div className={cn(CARD_CLASS, 'flex flex-col gap-2 p-4')}>
          <textarea
            data-writing-help="off"
            autoFocus
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={4}
            spellCheck={false}
            aria-label="Paste rows from Excel or Google Sheets"
            placeholder="Paste rows from Excel or Google Sheets"
            className={NOTE_FIELD_CLASS}
          />
          <Button size="lg" className="w-full font-display" disabled={!pastedFile} isLoading={work.isReading} onClick={() => { if (pastedFile) work.readFile(pastedFile); }}>Read the rows</Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPasting(true)}
          className="flex min-h-11 cursor-pointer items-center justify-center self-center rounded-xl px-4 text-sm font-display font-semibold text-primary-700 outline-none transition-colors duration-150 ease-out active:bg-primary-500/10 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300"
        >
          Paste rows instead
        </button>
      )}
      <section aria-label="What goes in the sheet" className="flex flex-col gap-1.5">
        <h2 className="px-1 t-meta font-display font-semibold text-text-secondary">What goes in the sheet</h2>
        <RowGroup>
          {COLUMNS.map(({ name, help }) => (
            <div key={name} className="flex min-h-13 items-center justify-between gap-4 py-2 pr-4">
              <span className="shrink-0 text-sm font-semibold text-text">{name}</span>
              <span className="text-right t-meta text-text-muted">{help}</span>
            </div>
          ))}
        </RowGroup>
      </section>
    </PhonePage>
  );
};
