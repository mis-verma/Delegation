import { useState } from 'react';
import { Download, FileDown, FileSpreadsheet, FileText, LoaderCircle, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { Dropdown, type DropdownAction } from '../dropdown/Dropdown';
import { csvBlob, downloadBlob, stackSheets, stampedFilename, workbookBlob, type ReportSheet, type TableRows } from '../../lib/exportTable';

export type ExportFormat = 'xlsx' | 'csv';

export type ExportTable = TableRows | { rows: TableRows; count: number } | { sheets: readonly ReportSheet[]; count: number };

export interface ExportSource {
  filename: string;
  getRows: () => ExportTable | Promise<ExportTable>;
  title?: string | readonly string[];
  sheetName?: string;
  label?: string;
}

export interface ExportMenuProps extends ExportSource {
  disabled?: boolean;
  more?: readonly ExportSource[];
  onExported?: (format: ExportFormat, rowCount: number) => void;
  'aria-label'?: string;
  className?: string;
  iconOnly?: boolean;
  /** Keeps the word "Export" beside the icon on phones too, where the button sits among labelled ones. */
  labelOnPhone?: boolean;
  /** Adds a PDF choice; the caller decides how the PDF is made (usually a print view). */
  pdf?: { onSelect: () => void; hint?: string };
  /** Adds an email choice, which opens the caller's own window. */
  onEmail?: () => void;
}

const FORMATS: { format: ExportFormat; label: string; hint: string; icon: typeof FileText; tile: string }[] = [
  { format: 'xlsx', label: 'Excel', hint: 'Coloured, ready to share', icon: FileSpreadsheet, tile: 'bg-success-strong' },
  { format: 'csv', label: 'CSV', hint: 'Plain data for other tools', icon: FileText, tile: 'bg-primary-600' },
];

const isPlainTable = (table: ExportTable): table is TableRows => Array.isArray(table);

const withTitle = (rows: TableRows, title: readonly string[]): TableRows => (title.length ? [...title.map((line) => [line]), [], ...rows] : rows);

const buildFile = (format: ExportFormat, table: ExportTable, title: readonly string[], sheetName?: string): Blob => {
  if (!isPlainTable(table) && 'sheets' in table) {
    return format === 'csv'
      ? csvBlob(withTitle(stackSheets(table.sheets), title))
      : workbookBlob(table.sheets.map((sheet) => ({ ...sheet, rows: withTitle(sheet.rows, title), titleRows: title.length })));
  }
  const rows = withTitle(isPlainTable(table) ? table : table.rows, title);
  return format === 'csv'
    ? csvBlob(rows)
    : workbookBlob([{ name: sheetName ?? title[0]?.split(',')[0] ?? 'Sheet1', rows, titleRows: title.length }]);
};

export const ExportMenu = ({ disabled, more, onExported, 'aria-label': ariaLabel = 'Export', className, iconOnly = false, labelOnPhone = false, pdf, onEmail, ...main }: ExportMenuProps) => {
  const [busy, setBusy] = useState(false);
  const sources: ExportSource[] = [main, ...(more ?? [])];
  const grouped = sources.length > 1;

  const run = async (source: ExportSource, format: ExportFormat) => {
    if (busy) return;
    setBusy(true);
    try {
      const table = await source.getRows();
      const count = isPlainTable(table) ? Math.max(0, table.length - 1) : table.count;
      const title = source.title === undefined ? [] : typeof source.title === 'string' ? [source.title] : source.title;
      const filename = stampedFilename(source.filename, format);
      downloadBlob(buildFile(format, table, title, source.sheetName), filename);
      toast.success(`Exported ${count} ${count === 1 ? 'row' : 'rows'}`, { description: filename });
      onExported?.(format, count);
    } catch {
      toast.error("Couldn't build the file. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const items: DropdownAction[] = [
    ...sources.flatMap((source, i) => FORMATS.map(({ format, label, hint, icon, tile }, row) => ({
      label, hint, icon, tone: tile,
      heading: row > 0 ? undefined : grouped ? source.label ?? (i === 0 ? 'This view' : source.filename) : 'Download as',
      separatorBefore: i > 0 && row === 0,
      onClick: () => void run(source, format),
    }))),
    ...(pdf ? [{ label: 'PDF', hint: pdf.hint ?? 'Ready to print or share', icon: FileDown, tone: 'bg-alert', onClick: pdf.onSelect }] : []),
    ...(onEmail ? [{ label: 'Email', hint: 'Send it to people in the app', icon: Mail, tone: 'bg-warning', separatorBefore: true, onClick: onEmail }] : []),
  ];

  return (
    <Dropdown
      title={ariaLabel}
      items={items}
      trigger={(
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || busy}
          aria-label={ariaLabel}
          aria-busy={busy}
          title={ariaLabel}
          className={cn('shrink-0 gap-1.5 pointer-coarse:min-w-11 max-sm:px-2.5', iconOnly && 'size-9 px-0 pointer-coarse:size-11', className)}
        >
          {busy ? <LoaderCircle size={14} strokeWidth={2.5} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download size={14} strokeWidth={2.5} aria-hidden="true" />}
          <span className={iconOnly ? 'sr-only' : labelOnPhone ? undefined : 'hidden sm:inline'}>{busy ? 'Preparing' : 'Export'}</span>
        </Button>
      )}
    />
  );
};
