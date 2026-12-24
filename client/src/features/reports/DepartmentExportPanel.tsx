import { useMemo, useState } from 'react';
import { Building2, Rows3 } from 'lucide-react';
import { Segmented, SelectDropdown } from '../../components';
import { useDepartmentReportMutation } from './useReportExport';
import { useExportRange } from './useExportRange';
import { ExportField, ExportLayout, ExportSummary, FormatField, PeriodField } from './ExportFields';
import { useDepartmentsQuery } from '../tickets/hook';
import type {
  DepartmentReportContent,
  DepartmentReportGranularity,
  DepartmentReportModule,
  ReportExportParams,
  ReportFormat,
} from '../../api/reports';
import type { ReportPreset } from './dateRangePresets';

const PRESETS: readonly ReportPreset[] = ['weekly', 'monthly', 'lastMonth', 'quarterly', 'yearly', 'allTime'];

const ALL_DEPARTMENTS = 'all-departments';

const GRANULARITY_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
] as const;

const CONTENT_OPTIONS = [
  { value: 'summary', label: 'Summary' },
  { value: 'periods', label: 'By period' },
  { value: 'details', label: 'All records' },
] as const;

const CONTENT_HINT: Record<'csv' | 'pdf', Record<DepartmentReportContent, string>> = {
  csv: {
    summary: 'One row per department with counts, overdue, on-time rate and average days to finish.',
    periods: 'One row per department and week or month, ready to pivot or chart.',
    details: 'Every record in the period, one per row.',
  },
  pdf: {
    summary: 'A printable page with the department table and the week or month breakdown.',
    periods: 'A printable table with one row per department and week or month.',
    details: 'Every record in the period, up to 5,000 rows. Use Excel for more.',
  },
};

type Filters = Pick<ReportExportParams, 'category' | 'status' | 'priority' | 'departmentId' | 'assigneeIds'>;

interface DepartmentExportPanelProps {
  reportModule: DepartmentReportModule;
  description: string;
  filters?: Filters;
}

export const DepartmentExportPanel = ({ reportModule, description, filters }: DepartmentExportPanelProps) => {
  const range = useExportRange('monthly');
  const [format, setFormat] = useState<ReportFormat>('xlsx');
  const [content, setContent] = useState<DepartmentReportContent>('summary');
  const [granularity, setGranularity] = useState<DepartmentReportGranularity>('auto');
  const [departmentId, setDepartmentId] = useState(ALL_DEPARTMENTS);
  const { data: departments = [] } = useDepartmentsQuery();
  const exportMutation = useDepartmentReportMutation(reportModule);

  const departmentOptions = useMemo(
    () => [
      { value: ALL_DEPARTMENTS, label: 'All departments' },
      ...departments
        .filter((d) => d.isActive)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((d) => ({ value: d.id, label: d.name })),
    ],
    [departments],
  );

  const noun = reportModule === 'tickets' ? 'tickets' : 'delegations';

  const handleDownload = () => {
    if (!range.ready) return;
    exportMutation.mutate({
      ...filters,
      ...range.resolve(),
      format,
      content,
      granularity,
      ...(departmentId !== ALL_DEPARTMENTS ? { departmentId } : {}),
    });
  };

  return (
    <ExportLayout
      description={description}
      summary={
        <ExportSummary
          period={range.label}
          format={format}
          scope={[
            { key: 'department', icon: Building2, label: departmentOptions.find((o) => o.value === departmentId)?.label ?? 'All departments' },
            { key: 'group', icon: Rows3, label: `Grouped ${(GRANULARITY_OPTIONS.find((o) => o.value === granularity)?.label ?? 'Auto').toLowerCase()}` },
          ]}
          ready={range.ready}
          isPending={exportMutation.isPending}
          onDownload={handleDownload}
        />
      }
    >
      <PeriodField presets={PRESETS} mode={range.mode} onMode={range.setMode} customRange={range.customRange} onCustomRange={range.setCustomRange} />

      <ExportField label="Department">
        <SelectDropdown
          value={departmentId}
          onChange={setDepartmentId}
          options={departmentOptions}
          aria-label={`Department to export ${noun} for`}
        />
      </ExportField>

      <ExportField label="Group by" hint="Auto uses weeks for short periods and months for longer ones.">
        <Segmented solid label="Group by" options={GRANULARITY_OPTIONS} value={granularity} onChange={setGranularity} className="flex w-full sm:inline-flex sm:w-fit [&>button]:flex-1 sm:[&>button]:flex-none" />
      </ExportField>

      <FormatField value={format} onChange={setFormat} />

      {format === 'xlsx' ? (
        <p className="-mt-2 t-meta text-text-muted">One file with three sheets: by department, by period, and every record.</p>
      ) : (
        <ExportField label="What to download" hint={CONTENT_HINT[format][content]}>
          <Segmented solid label="What to download" options={CONTENT_OPTIONS} value={content} onChange={setContent} className="w-fit" />
        </ExportField>
      )}
    </ExportLayout>
  );
};
