import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Copy, FileDown, Store as StoreIcon, UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { CARD_CLASS } from '@/components/card';
import { BrandLogo, Button, DateRangePicker, EmptyState, InlineError, Skeleton, type DateRangeValue } from '../../../components';
import { checklistInstanceApi, type DayReport } from '../../../api/checklistInstances';
import { useAuth } from '../../../context/AuthContext';
import { dayKey, keyToDate } from '../../../lib/dayKey';
import { dayRangeText } from '../../../lib/dayText';
import { changeUrlParams } from '../../../lib/changeUrlParams';
import { useGoBack } from '../../../lib/historyBack';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { DayResponses } from './DayResponses';
import { ReportBadge } from './ReportBadge';
import { daysAround, groupByDay } from './dayReport';
import { printWithPhotos } from './printWithPhotos';
import { formatDateTime } from './submissionFormat';
import { usePrintInLightTheme } from './usePrintInLightTheme';

const MAX_RANGE_DAYS = 31;
const WIDTH = 'w-full max-w-5xl';

const responsesText = (n: number) => `${n} ${n === 1 ? 'response' : 'responses'}`;

/** The phone app has no print window, so it hands over the address instead. */
const copyLink = async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied', { description: 'Open it in Chrome and press Download PDF.' });
  } catch {
    toast.error("Couldn't copy the link. Open this page in Chrome to save the PDF.");
  }
};

const ReportBody = ({ report, period }: { report: DayReport; period: string }) => {
  const groups = useMemo(() => groupByDay(report.runs), [report.runs]);
  return (
    <div className={cn(WIDTH, 'flex flex-col gap-4 print:max-w-none')}>
      <header className={cn(CARD_CLASS, 'flex flex-col gap-3 px-4 py-4 sm:px-6 print:rounded-none print:border-0 print:px-0 print:pt-0 print:shadow-none')}>
        <div className="flex items-center justify-between gap-3">
          <BrandLogo className="size-5" textClassName="t-meta" />
          <span className="t-meta font-semibold text-text-muted">Printed {formatDateTime(new Date().toISOString())}</span>
        </div>
        <h1 className="t-title font-display font-bold tracking-tight text-text">{report.checklist?.name}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <ReportBadge tone="plain" icon={CalendarDays} label={period} />
          {report.checklist && <ReportBadge tone="plain" icon={StoreIcon} label={report.checklist.storeName} />}
          <ReportBadge tone="plain" icon={UsersRound} label={responsesText(report.total)} />
        </div>
        {report.total > report.runs.length && (
          <p className="text-sm font-medium text-danger">Only the first {report.runs.length} of {report.total} responses are here. Pick fewer days to get them all.</p>
        )}
      </header>
      {groups.map(({ day, runs }) => <DayResponses key={day} day={day} runs={runs} />)}
    </div>
  );
};

/** What everyone answered on one checklist or audit, day by day with their photos, ready to save as a PDF. */
export const DayReportPage = () => {
  const { definitionId = '' } = useParams();
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const storeId = params.get('store') ?? '';
  const from = params.get('from') ?? undefined;
  const to = params.get('to') ?? undefined;
  const goBack = useGoBack('/checklists/approvals');
  const pageRef = useRef<HTMLDivElement>(null);
  const [preparing, setPreparing] = useState(false);
  usePrintInLightTheme();

  const { data, isPending, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ['checklist-instances', 'day-report', definitionId, storeId, from ?? '', to ?? ''],
    queryFn: () => checklistInstanceApi.getDayReport(definitionId, { storeId, from, to }),
    enabled: !!token && !!definitionId && !!storeId,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });

  const shown = useMemo<DateRangeValue>(() => (data?.from && data.to ? { from: keyToDate(data.from), to: keyToDate(data.to) } : { from: null, to: null }), [data]);
  const around = data ? daysAround(data) : {};
  const period = data?.from && data.to ? dayRangeText(data.from, data.to) : '';
  const fileName = data?.checklist ? `${data.checklist.name}, ${data.checklist.storeName}, ${period}` : null;

  useEffect(() => {
    if (!fileName) return;
    const previous = document.title;
    document.title = fileName;
    return () => { document.title = previous; };
  }, [fileName]);

  const showDays = (first: string, last = first) => changeUrlParams(setParams, (next) => {
    next.set('from', first);
    next.set('to', last);
  });

  const showLatest = () => changeUrlParams(setParams, (next) => {
    next.delete('from');
    next.delete('to');
  });

  const download = async () => {
    if (!pageRef.current) return;
    setPreparing(true);
    await printWithPhotos(pageRef.current);
    setPreparing(false);
  };

  const step = (label: string, day: string | undefined, Icon: typeof ChevronLeft) => (
    <Button variant="outline" aria-label={label} title={label} disabled={!day || isPlaceholderData} onClick={() => day && showDays(day)} className="size-10 shrink-0 px-0 pointer-coarse:size-11">
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );

  return (
    <div className="flex min-h-svh w-full flex-col items-center gap-4 bg-background px-4 pb-6 text-text print:min-h-0 print:bg-white print:p-0">
      <nav aria-label="Report actions" className={cn(WIDTH, 'sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-background py-3 pt-[max(0.75rem,env(safe-area-inset-top))] print:hidden')}>
        <Button variant="outline" onClick={goBack} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </Button>
        <div className="flex min-w-0 items-center gap-2 max-sm:order-last max-sm:w-full">
          {step('Earlier day', around.earlier, ChevronLeft)}
          <div className="min-w-0 flex-1 sm:w-60 sm:flex-none">
            <DateRangePicker value={shown} onChange={(range) => (range.from && range.to ? showDays(dayKey(range.from), dayKey(range.to)) : showLatest())} placeholder="Pick a day" maxSpanDays={MAX_RANGE_DAYS} />
          </div>
          {step('Later day', around.later, ChevronRight)}
        </div>
        {Capacitor.isNativePlatform() ? (
          <Button variant="primary" onClick={() => void copyLink()} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
            <Copy className="size-4" aria-hidden="true" />
            Copy link for PDF
          </Button>
        ) : (
          <Button variant="primary" isLoading={preparing} onClick={() => void download()} disabled={!data?.runs.length || isPlaceholderData} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
            <FileDown className="size-4" aria-hidden="true" />
            Download PDF
          </Button>
        )}
      </nav>

      <div ref={pageRef} aria-busy={isPlaceholderData} className={cn('flex w-full flex-col items-center transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
        {isPending && storeId ? (
          <div role="status" aria-label="Loading the responses" className={cn(WIDTH, 'flex flex-col gap-4')}>
            <Skeleton className="h-32 rounded-2xl" />
            {[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
          </div>
        ) : isError && !data ? (
          <div className={WIDTH}><InlineError message="Couldn't load the responses." onRetry={() => void refetch()} /></div>
        ) : !data?.runs.length ? (
          <EmptyState icon={FileDown} title="No responses on this day" description={data?.days.length ? 'Pick another day, or press the arrows to go to a day with responses.' : 'Nobody has sent this one in yet.'} />
        ) : (
          <ReportBody report={data} period={period} />
        )}
      </div>
    </div>
  );
};
