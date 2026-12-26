import type { ReactNode } from 'react';
import { CalendarRange, Download, FileSpreadsheet, FileText, Table, type LucideIcon } from 'lucide-react';
import { Button, DateRangePicker, IconChip, PANEL_CLASS, Segmented, ToggleChip, type DateRangeValue } from '../../components';
import { PRESET_LABELS, type ReportPreset } from './dateRangePresets';
import { cn } from '@/lib/utils';
import type { RangeMode } from './useExportRange';
import type { ReportFormat } from '../../api/reports';

export const ExportField = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="flex flex-col gap-2">
    <span className="t-label">{label}</span>
    {children}
    {hint && <p className="t-meta text-text-muted">{hint}</p>}
  </div>
);

interface PeriodFieldProps {
  presets: readonly ReportPreset[];
  mode: RangeMode;
  onMode: (mode: RangeMode) => void;
  customRange: DateRangeValue;
  onCustomRange: (range: DateRangeValue) => void;
}

export const PeriodField = ({ presets, mode, onMode, customRange, onCustomRange }: PeriodFieldProps) => (
  <ExportField label="Period">
    <div role="group" aria-label="Period" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
      {presets.map((preset) => (
        <ToggleChip key={preset} on={mode === preset} onClick={() => onMode(preset)} className="justify-center">
          {PRESET_LABELS[preset]}
        </ToggleChip>
      ))}
      <ToggleChip on={mode === 'custom'} onClick={() => onMode('custom')} className="justify-center max-sm:col-span-full">
        Custom range
      </ToggleChip>
    </div>
    {mode === 'custom' && <DateRangePicker value={customRange} onChange={onCustomRange} placeholder="Select a date range" />}
  </ExportField>
);

const FORMAT_OPTIONS = [
  { value: 'xlsx', label: 'Excel', icon: <FileSpreadsheet className="size-3.5" aria-hidden="true" /> },
  { value: 'pdf', label: 'PDF', icon: <FileText className="size-3.5" aria-hidden="true" /> },
  { value: 'csv', label: 'CSV', icon: <Table className="size-3.5" aria-hidden="true" /> },
] as const;

export const FormatField = ({ value, onChange }: { value: ReportFormat; onChange: (format: ReportFormat) => void }) => (
  <ExportField label="Format">
    <Segmented solid label="File format" options={FORMAT_OPTIONS} value={value} onChange={onChange} className="flex w-full sm:inline-flex sm:w-fit [&>button]:flex-1 sm:[&>button]:flex-none" />
  </ExportField>
);

const FORMAT_LOOK: Record<ReportFormat, { label: string; icon: LucideIcon; tone: string }> = {
  xlsx: { label: 'Excel file', icon: FileSpreadsheet, tone: 'bg-success-strong' },
  pdf: { label: 'PDF file', icon: FileText, tone: 'bg-alert' },
  csv: { label: 'CSV file', icon: Table, tone: 'bg-primary-700 dark:bg-primary-400' },
};

export type ExportScopeChip = { key: string; icon: LucideIcon; label: string };

interface ExportSummaryProps {
  period: string;
  format: ReportFormat;
  scope: ExportScopeChip[];
  ready: boolean;
  isPending: boolean;
  onDownload: () => void;
}

/** What the file will hold, with its Download button. Stays in view beside the filters when there is room. */
export const ExportSummary = ({ period, format, scope, ready, isPending, onDownload }: ExportSummaryProps) => {
  const look = FORMAT_LOOK[format];
  return (
    <section aria-label="Your file" className={cn(PANEL_CLASS, 'flex flex-col gap-4 p-4 @3xl:sticky @3xl:top-2 @3xl:self-start')}>
      <h3 className="t-card font-display font-bold text-text">Your file</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        <IconChip icon={CalendarRange} tone="bg-primary-800 dark:bg-primary-400" label={period} />
        <IconChip icon={look.icon} tone={look.tone} label={look.label} />
        {scope.map((chip) => <IconChip key={chip.key} icon={chip.icon} tone="bg-coral-500" label={chip.label} />)}
      </div>
      <Button
        variant="primary"
        className="w-full gap-1.5 font-display pointer-coarse:min-h-11"
        onClick={onDownload}
        isLoading={isPending}
        disabled={!ready || isPending}
      >
        {!isPending && <Download size={16} aria-hidden="true" />}
        {isPending ? 'Preparing download' : `Download ${period}`}
      </Button>
    </section>
  );
};

/** Filters and the file summary: side by side on a wide page, stacked on a phone and in the export popup. */
export const ExportLayout = ({ description, summary, children }: { description: string; summary: ReactNode; children: ReactNode }) => (
  <div className="@container">
    <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
      <div className={cn(PANEL_CLASS, 'flex min-w-0 flex-col gap-4 p-4 sm:p-5')}>
        <p className="t-meta text-text-muted">{description}</p>
        {children}
      </div>
      {summary}
    </div>
  </div>
);
