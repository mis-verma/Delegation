import { useMemo, useState } from 'react';
import { Building2, ChevronDown, Clock, Download, User } from 'lucide-react';
import { Button, Combobox, IconChip, PriorityChip, Switch, ToggleChip } from '../../components';
import {
  FIELD_RING,
  IMPORT_INPUT,
  ImportFooter,
  ImportModal,
  ImportIssue,
  ImportPickBar,
  ImportTable,
  ImportUpload,
  type ImportColumn,
  type SheetColumn,
} from '../../components/importDialog';
import { cn } from '@/lib/utils';
import { csvBlob, downloadBlob } from '../../lib/exportTable';
import { notifyError } from '../../lib/queryHelpers';
import { categoryApi, type CategoryHistoryPreview, type CategoryPriority, type ProposalSubcategory } from '../../api/categories';
import { PRIORITY_CONFIG } from '../tickets/ticketDisplay';
import { EMPTY_OPTIONS, MIN_ROWS_BY_DEFAULT, defaultOptions, hasOwnValues, isActionable, newSubcategories, toRows, unmatchedTeams, type CategoryRow, type RowOptions } from './categoryImportRows';
import { useCategoryDefaults, useCreateManyCategoriesMutation, useDownloadCategoriesMutation } from './hook';
import { formatTatHours } from './tatFormat';

interface ImportCategoriesModalProps {
  onClose: () => void;
}

const COLUMNS: readonly SheetColumn[] = [
  { name: 'Category', required: true, help: 'The name people will pick' },
  { name: 'Sub Category', required: false, help: 'One per row. Repeat the category on each row' },
  { name: 'Department', required: false, help: 'The team that handles it, named as in Karya' },
  { name: 'Assigned To', required: false, help: 'Email or full name. Empty = the team head picks' },
  { name: 'Priority', required: false, help: 'Low, Medium, High or Critical' },
  { name: 'Due Hours', required: false, help: 'Like 24 or 48. Empty = the standard due time' },
];

const PRIORITY_VALUES: CategoryPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const PRIORITY_OPTIONS = PRIORITY_VALUES.map((value) => ({ value, label: PRIORITY_CONFIG[value].label }));

const downloadTemplate = () =>
  downloadBlob(
    csvBlob([
      COLUMNS.map((c) => c.name),
      ['Printer not working', 'Toner', 'IT Department', 'nitin@yourcompany.in', 'High', 24],
      ['Printer not working', 'Paper jam', 'IT Department', 'nitin@yourcompany.in', 'High', 24],
      ['Bank change', '', 'Accounts Department', '', 'Medium', 48],
    ]),
    'categories-template.csv',
  );

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const addLabelOf = (categories: number, subcategories: number) => {
  const parts = [
    ...(categories > 0 ? [plural(categories, 'category', 'categories')] : []),
    ...(subcategories > 0 ? [plural(subcategories, 'sub category', 'sub categories')] : []),
  ];
  return parts.length ? `Add ${parts.join(' and ')}` : 'Pick the ones to add';
};

interface SubcategoryBreakdownProps {
  rowName: string;
  subcategories: ProposalSubcategory[];
}

const SubcategoryBreakdown = ({ rowName, subcategories }: SubcategoryBreakdownProps) => (
  <ul className="flex flex-col rounded-lg border border-border bg-surface" aria-label={`Sub category details of ${rowName}`}>
    {subcategories.map((sub) => (
      <li key={sub.name} className="flex flex-col gap-1.5 border-b border-border/60 px-3 py-2 last:border-b-0 sm:flex-row sm:items-start sm:gap-3">
        <div className="flex min-w-0 flex-col sm:w-56 sm:shrink-0">
          <span className={`break-words font-display font-semibold ${sub.exists ? 'text-text-muted line-through' : 'text-text'}`}>{sub.name}</span>
          {sub.exists && <span className="t-meta text-text-muted">Already added</span>}
        </div>
        {!sub.exists && (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {sub.departmentId ? (
              <IconChip icon={Building2} label={sub.departmentName ?? 'Department'} title="Department" />
            ) : (
              <IconChip icon={Building2} tone="bg-solid-muted" label="Uses category department" title={sub.departmentName ? `"${sub.departmentName}" did not match a department` : 'No department on this row'} />
            )}
            {sub.priority && <PriorityChip meta={PRIORITY_CONFIG[sub.priority]} />}
            {sub.tatHours !== null && <IconChip icon={Clock} label={formatTatHours(sub.tatHours)} title="Due time" />}
            {(sub.personName || sub.assigneeId) && <IconChip icon={User} label={sub.personName ?? 'Person'} title="Goes to" />}
          </div>
        )}
      </li>
    ))}
  </ul>
);

const detailsLabel = (expanded: boolean, custom: number) => {
  if (expanded) return 'Hide details';
  return custom > 0 ? `See what each of ${custom} gets` : 'See details';
};

interface CategoryNameProps {
  row: CategoryRow;
  expanded: boolean;
  onToggle: () => void;
}

const CategoryName = ({ row, expanded, onToggle }: CategoryNameProps) => {
  const custom = row.subcategories.filter((sub) => !sub.exists && hasOwnValues(sub)).length;
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <div className="flex min-w-0 flex-col">
        <span className="t-card font-display font-semibold break-words text-text">{row.name}</span>
        {row.exists && (
          <span className="t-meta text-text-muted">
            {newSubcategories(row).length > 0 ? 'Already added. Only the new sub categories are added.' : 'Already added'}
          </span>
        )}
      </div>
      {row.subcategories.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-1.5" aria-label={`Sub categories of ${row.name}`}>
            {row.subcategories.map((sub) => (
              <li key={sub.name} className={cn('rounded-md border border-border/60 bg-surface-hover/50 px-2 py-0.5 t-meta', sub.exists ? 'text-text-muted line-through' : 'text-text-secondary')}>
                {sub.name}
              </li>
            ))}
          </ul>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggle}
            className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md t-meta font-display font-semibold text-primary-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11 dark:text-primary-300"
          >
            <ChevronDown size={16} className={cn('transition-transform duration-150', expanded && 'rotate-180')} aria-hidden />
            {detailsLabel(expanded, custom)}
          </button>
        </>
      )}
      {row.warnings.map((warning) => <ImportIssue key={warning} tone="check">{warning}</ImportIssue>)}
    </div>
  );
};

export const ImportCategoriesModal = ({ onClose }: ImportCategoriesModalProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CategoryHistoryPreview | null>(null);
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [options, setOptions] = useState<RowOptions>(EMPTY_OPTIONS);
  const [reading, setReading] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const createMany = useCreateManyCategoriesMutation();
  const defaults = useCategoryDefaults();
  const download = useDownloadCategoriesMutation();

  const read = async (next: File, column?: string) => {
    setReading(true);
    try {
      const data = await categoryApi.historyPreview(next, column);
      const initial = defaultOptions(defaults);
      setFile(next);
      setPreview(data);
      setOptions(initial);
      setRows(toRows(data, initial));
      setOpen(new Set());
    } catch (err) {
      notifyError(err, "Couldn't read that file. Check it and try again.");
    } finally {
      setReading(false);
    }
  };

  const changeOptions = (change: Partial<RowOptions>) => {
    if (!preview) return;
    const next = { ...options, ...change };
    setOptions(next);
    setRows(toRows(preview, next));
  };

  const unmatched = useMemo(() => unmatchedTeams(preview), [preview]);

  const toggleOpen = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const patch = (key: string, change: Partial<CategoryRow>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...change } : r)));

  const chosen = rows.filter((r) => r.selected && isActionable(r));
  const chosenNew = chosen.filter((r) => !r.exists);
  const needsTeam = chosenNew.filter((r) => !r.departmentId).length;
  const badHours = chosenNew.filter((r) => r.hours.trim() && !(Number(r.hours) > 0)).length;
  const canCreate = chosen.length > 0 && needsTeam === 0 && badHours === 0;
  const subcategoryTotal = chosen.reduce((sum, r) => sum + newSubcategories(r).length, 0);

  const submit = () => {
    createMany.mutate(
      chosen.map((r) => ({
        name: r.name,
        departmentId: r.departmentId ?? '',
        tatHours: r.hours.trim() ? Number(r.hours) : null,
        priority: r.priority,
        assigneeIds: r.assigneeId ? [r.assigneeId] : undefined,
        existingCategoryId: r.existingCategoryId ?? undefined,
        subcategories: newSubcategories(r).map((sub) => ({
          name: sub.name,
          tatHours: sub.tatHours,
          priority: sub.priority,
          assigneeId: sub.assigneeId,
          departmentId: sub.departmentId,
        })),
      })),
      { onSuccess: ({ failed }) => { if (failed.length === 0) onClose(); } },
    );
  };

  const departmentOptions = useMemo(() => (preview?.departments ?? []).map((d) => ({ value: d.id, label: d.name })), [preview]);
  const peopleOptions = useMemo(() => (preview?.people ?? []).map((p) => ({ value: p.id, label: `${p.name} (${p.email})` })), [preview]);

  const columns: ImportColumn<CategoryRow>[] = [
    {
      key: 'name',
      label: 'Category',
      wide: true,
      className: 'lg:min-w-60 lg:max-w-72',
      render: (row) => <CategoryName row={row} expanded={open.has(row.key)} onToggle={() => toggleOpen(row.key)} />,
    },
    {
      key: 'team',
      label: 'Team',
      className: 'lg:min-w-44',
      render: (row) => (
        <Combobox
          label="Team"
          value={row.departmentId ?? ''}
          onChange={(v) => patch(row.key, { departmentId: v || null })}
          options={departmentOptions}
          emptyOptionLabel="Choose a team"
          placeholder="Choose a team"
          disabled={row.exists}
          className={FIELD_RING[row.selected && !row.departmentId && !row.exists ? 'fix' : 'ok']}
        />
      ),
    },
    {
      key: 'person',
      label: 'Person',
      className: 'lg:min-w-44',
      render: (row) => (
        <Combobox
          label="Person"
          value={row.assigneeId ?? ''}
          onChange={(v) => patch(row.key, { assigneeId: v || null })}
          options={peopleOptions}
          emptyOptionLabel="Nobody yet"
          placeholder={row.personName ?? 'Nobody yet'}
          disabled={row.exists}
        />
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      className: 'lg:min-w-32',
      render: (row) => (
        <Combobox
          label="Priority"
          value={row.priority ?? ''}
          onChange={(v) => patch(row.key, { priority: (v || null) as CategoryPriority | null })}
          options={PRIORITY_OPTIONS}
          emptyOptionLabel="Not set"
          placeholder="Not set"
          disabled={row.exists}
        />
      ),
    },
    {
      key: 'hours',
      label: 'Due (hours)',
      className: 'lg:min-w-28',
      render: (row) => (
        <>
          <input
            value={row.hours}
            onChange={(e) => patch(row.key, { hours: e.target.value })}
            disabled={row.exists}
            inputMode="numeric"
            placeholder="Default"
            aria-label={`Due hours for ${row.name}`}
            className={cn(IMPORT_INPUT, FIELD_RING[row.selected && !row.exists && row.hours.trim() && !(Number(row.hours) > 0) ? 'fix' : 'ok'])}
          />
          {Number(row.hours) > 0 && <span className="t-meta text-text-muted">{formatTatHours(Number(row.hours))}</span>}
        </>
      ),
    },
  ];

  const blocker = needsTeam > 0 ? `${needsTeam} ${needsTeam === 1 ? 'needs' : 'need'} a team.` : 'Check the due hours.';

  return (
    <ImportModal
      onClose={onClose}
      step={preview ? 1 : 0}
      steps={['Add rows', 'Check']}
      title="Add categories from a file"
      description="Upload a list of categories. Check the list, then add the ones you want."
      dirty={!!preview}
      footer={preview ? (
        <ImportFooter
          onBack={() => { setPreview(null); setFile(null); setRows([]); }}
          label={addLabelOf(chosenNew.length, subcategoryTotal)}
          onSubmit={submit}
          disabled={!canCreate}
          isPending={createMany.isPending}
          blocker={chosen.length > 0 && !canCreate ? blocker : null}
        />
      ) : undefined}
    >
      {!preview ? (
        <ImportUpload
          onFile={(next) => void read(next)}
          reading={reading}
          columns={COLUMNS}
          note="Names already in Karya are skipped, but new sub categories under them are added."
          actions={(
            <>
              <Button variant="outline" size="sm" onClick={downloadTemplate}>
                <Download size={16} aria-hidden="true" />
                Download template
              </Button>
              <Button variant="outline" size="sm" isLoading={download.isPending} onClick={() => download.mutate('xlsx')}>
                {!download.isPending && <Download size={16} aria-hidden="true" />}
                Download my current list
              </Button>
            </>
          )}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ImportPickBar
            picked={chosen.length}
            total={rows.length}
            pickable={rows.filter(isActionable).length}
            issue={needsTeam > 0 ? { tone: 'fix', text: `${needsTeam} without a team` } : null}
            onPickAll={(picked) => setRows((prev) => prev.map((r) => ({ ...r, selected: picked && isActionable(r) })))}
          />

          {preview.columns.length > 1 && (
            <div role="group" aria-label="Group by" className="flex flex-wrap items-center gap-1.5">
              <span className="t-label">Group by</span>
              {preview.columns.map((column) => (
                <ToggleChip key={column} on={preview.nameColumn === column} disabled={reading} onClick={() => file && void read(file, column)}>
                  {column}
                </ToggleChip>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-lg border border-border/60 bg-surface-hover/40 p-3 sm:flex-row sm:items-end sm:gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="t-label">Team for every category</span>
              <Combobox
                label="Team for every category"
                value={options.departmentId}
                onChange={(value) => changeOptions({ departmentId: value })}
                options={departmentOptions}
                emptyOptionLabel="As written in the file"
                placeholder="As written in the file"
              />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <Switch checked={options.fillHead} onChange={(next) => changeOptions({ fillHead: next })} />
              <span className="t-label">Blank person goes to the team head</span>
            </label>
          </div>

          {unmatched.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-late/40 bg-late/5 p-3">
              <p className="t-card font-display font-semibold text-text">
                {unmatched.length} {unmatched.length === 1 ? 'team name in your file is' : 'team names in your file are'} not an exact match
              </p>
              <ul className="flex flex-col gap-2">
                {unmatched.map(({ text, rows: count, guess }) => (
                  <li key={text} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <span className="min-w-0 flex-1 t-meta font-display font-semibold break-words text-text-secondary">
                      "{text}" <span className="font-medium text-text-muted">on {plural(count, 'row', 'rows')}</span>
                    </span>
                    <div className="sm:w-64">
                      <Combobox
                        label="Pick the team"
                        value={options.mapping[text] ?? guess}
                        onChange={(value) => changeOptions({ mapping: { ...options.mapping, [text]: value } })}
                        options={departmentOptions}
                        emptyOptionLabel="Pick the team"
                        placeholder="Pick the team"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ImportTable
            label="Categories in your file"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.key}
            rowName={(r) => r.name}
            isPicked={(r) => r.selected && isActionable(r)}
            canPick={isActionable}
            onPick={(r, selected) => patch(r.key, { selected })}
            details={(r) => open.has(r.key) && r.subcategories.length > 0 && <SubcategoryBreakdown rowName={r.name} subcategories={r.subcategories} />}
          />
          <p className="t-meta text-text-muted">
            {plural(preview.totalRows, 'row', 'rows')} read. {preview.isList ? 'Every category in your list is picked.' : `Categories with fewer than ${MIN_ROWS_BY_DEFAULT} tickets are not picked.`} Names already in Karya are skipped.
          </p>
        </div>
      )}
    </ImportModal>
  );
};
