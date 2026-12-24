import { useEffect, useMemo, useRef } from 'react';
import { ChevronRight, ListTree, ZoomIn } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ExplorerRow, ExplorerView, MatrixBucket, MatrixCell, MatrixParams, MatrixPeriod } from '../../../../api/scores';
import { Button, ExportMenu, InlineError, Modal, Skeleton } from '../../../../components';
import { exportPct, exportTitle, type TableRows } from '../../../../lib/exportTable';
import { formatPct, roundPct } from '../../../../lib/percent';
import { MODULE_LABEL, SCORE_LABEL } from '../../../../lib/scoreLabels';
import { CATEGORY_ICON, CATEGORY_TILE } from '../../../dashboard/categoryLook';
import { TONE_TEXT, toneOf } from './vivid';
import { drillTargets } from '../../../scores/scoresDisplay';
import { bucketTitle } from './biTimeUtils';
import { BI_MODULES, type DetailRow } from './biMetrics';
import { ScoreRing } from './ScoreRing';
import { useBiMatrix } from './useBiMatrix';
import { CountsLine } from '../../../scores/ScorePct';

export interface BiDetail {
  row: DetailRow;
  bucketIndex: number | null;
}

interface BiDetailDialogProps {
  detail: BiDetail | null;
  win: { from: string; to: string; label: string };
  matrixParams: MatrixParams | null;
  onClose: () => void;
  onDrill: (row: Pick<ExplorerRow, 'id' | 'name' | 'kind'>, view: ExplorerView) => void;
  onZoom: (bucket: MatrixBucket) => void;
  allowZoom?: boolean;
}

const CARD_COLS: Readonly<Record<number, string>> = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' };

const PERIOD_LABEL_SR: Record<MatrixPeriod, string> = { day: 'day by day', week: 'week by week', month: 'month by month' };

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'row';
const cellPct = (value: number | null) => (roundPct(value) === null ? '–' : formatPct(value));

/** What the row is, so a short name like "IT" reads as a team and not a stray word. */
const KIND_LABEL: Record<DetailRow['kind'], string> = {
  department: 'Team', store: 'Store', person: 'Person', checklist: 'Checklist', module: 'Module', total: 'Everyone', unassigned: 'Unassigned',
};

const joinAnd = (items: readonly string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const detailSubtitle = (row: DetailRow, winLabel: string) =>
  [KIND_LABEL[row.kind], row.kind === 'person' ? row.departmentName : undefined, winLabel].filter(Boolean).join(' · ');

interface BodyProps extends Omit<BiDetailDialogProps, 'detail'> {
  detail: BiDetail;
}

const Body = ({ detail, matrixParams, onClose, onZoom, allowZoom = true }: BodyProps) => {
  const { row, bucketIndex } = detail;
  const query = useBiMatrix(matrixParams);
  const matrix = query.data;
  const cells = useMemo<(MatrixCell | null)[]>(() => {
    if (!matrix) return [];
    return row.id === 'total' ? matrix.total.cells : matrix.rows.find((r) => r.id === row.id)?.cells ?? [];
  }, [matrix, row.id]);
  const period = matrix?.period ?? 'day';

  const tableBoxRef = useRef<HTMLDivElement>(null);

  // Only the table scrolls to the picked period, so the popup itself still opens on completion and compliance.
  useEffect(() => {
    const box = tableBoxRef.current;
    const picked = box?.querySelector<HTMLTableRowElement>('tr[data-picked]');
    if (box && picked) box.scrollTop = picked.offsetTop - box.clientHeight / 2;
  }, [bucketIndex, matrix]);

  const pickedBucket = bucketIndex !== null ? matrix?.buckets[bucketIndex] : undefined;
  // Modules with nothing due get one shared line instead of a card of dashes, and no table columns.
  const scored = BI_MODULES.filter((m) => row.whole[m].due > 0);
  const idle = BI_MODULES.filter((m) => row.whole[m].due === 0);
  // Periods where nothing at all was due are left out of the table (the one you picked always stays).
  const shownRows = cells
    .map((cell, i) => ({ cell, i, bucket: matrix?.buckets[i] }))
    .filter(({ cell, i, bucket }) => !!bucket && (i === bucketIndex || scored.some((m) => (cell?.[m].due ?? 0) > 0)));
  const hiddenRows = cells.length - shownRows.length;
  const canZoom = allowZoom && (matrix?.buckets.length ?? 0) > 1;

  return (
    <div className="flex flex-col gap-4">
      {pickedBucket && (
        <p className="t-meta font-medium text-text-muted">You picked {bucketTitle(period, pickedBucket)}</p>
      )}

      {scored.length > 0 && (
        <div className={cn('grid grid-cols-1 gap-3', CARD_COLS[scored.length])}>
          {scored.map((m) => {
            const b = row.whole[m];
            const Icon = CATEGORY_ICON[m];
            return (
              <section key={m} aria-label={MODULE_LABEL[m]} className="flex flex-col gap-3 rounded-xl border border-border/60 bg-surface p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg text-white', CATEGORY_TILE[m])} aria-hidden="true">
                      <Icon className="size-4" strokeWidth={2.25} />
                    </span>
                    <h3 className="t-card font-display font-bold text-text">{MODULE_LABEL[m]}</h3>
                  </span>
                  <span className={cn('t-card font-display font-extrabold tabular-nums', TONE_TEXT[toneOf(b.score)])} title={SCORE_LABEL.overall}>
                    {cellPct(b.score)}
                  </span>
                </div>
                <div className="flex items-start justify-around gap-2">
                  <figure className="flex flex-col items-center gap-1">
                    <ScoreRing value={b.completion} size={64} stroke={7} label={`${MODULE_LABEL[m]} ${SCORE_LABEL.completion}`} />
                    <figcaption className="t-meta font-display font-semibold text-text-secondary">{SCORE_LABEL.completion}</figcaption>
                  </figure>
                  <figure className="flex flex-col items-center gap-1">
                    <ScoreRing value={b.compliance} size={64} stroke={7} label={`${MODULE_LABEL[m]} ${SCORE_LABEL.compliance}`} />
                    <figcaption className="t-meta font-display font-semibold text-text-secondary">{SCORE_LABEL.compliance}</figcaption>
                  </figure>
                </div>
                <CountsLine due={b.due} done={b.done} late={b.late} notDone={0} />
              </section>
            );
          })}
        </div>
      )}

      {idle.length > 0 && (
        <p className="rounded-xl border border-border/60 bg-surface px-3 py-2.5 t-meta font-medium text-text-muted">
          {scored.length === 0 ? 'Nothing was due in this period.' : `Nothing due for ${joinAnd(idle.map((m) => MODULE_LABEL[m]))} in this period.`}
        </p>
      )}

      <section aria-label="Period by period" className="flex flex-col gap-2">
        <h3 className="t-card font-display font-bold text-text">By {period}</h3>
        {query.isError && !matrix ? (
          <InlineError message="Could not load the breakdown." onRetry={() => void query.refetch()} />
        ) : !matrix ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : shownRows.length === 0 ? (
          <p className="t-meta font-medium text-text-muted">Nothing was due in any {period} of this period.</p>
        ) : (
          <>
          <div ref={tableBoxRef} className="max-h-72 overflow-auto rounded-xl border border-border/60">
            <table className="w-full border-separate border-spacing-0 t-meta">
              <caption className="sr-only">{row.name}, {PERIOD_LABEL_SR[period]} figures</caption>
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th scope="col" rowSpan={2} className="sticky left-0 z-10 min-w-24 border-b border-border/60 bg-surface px-3 py-2 text-left font-display font-semibold text-text-muted">Period</th>
                  {scored.map((m) => (
                    <th key={m} scope="colgroup" colSpan={2} className="border-b border-l border-border/60 px-2 py-1 text-center font-display font-bold text-text-secondary">{MODULE_LABEL[m]}</th>
                  ))}
                  {canZoom && <th scope="col" rowSpan={2} className="border-b border-l border-border/60 px-2 py-2 text-center font-display font-semibold text-text-muted"><span className="sr-only">Zoom</span></th>}
                </tr>
                <tr>
                  {scored.flatMap((m) => [
                    <th key={`${m}-c`} scope="col" className="border-b border-l border-border/60 px-2 py-1 text-right font-display font-semibold text-text-muted whitespace-nowrap">{SCORE_LABEL.completion}</th>,
                    <th key={`${m}-q`} scope="col" className="border-b border-border/60 px-2 py-1 text-right font-display font-semibold text-text-muted whitespace-nowrap">{SCORE_LABEL.compliance}</th>,
                  ])}
                </tr>
              </thead>
              <tbody>
                {shownRows.map(({ cell, i, bucket }) => {
                  if (!bucket) return null;
                  const picked = bucketIndex === i;
                  return (
                    <tr key={i} data-picked={picked || undefined} className={cn(picked && 'bg-primary-500/10')}>
                      <th scope="row" className="sticky left-0 border-b border-border/40 bg-surface px-3 py-1.5 text-left font-display font-semibold text-text">
                        <span className={cn('block', picked && 'text-primary-700 dark:text-primary-300')}>{bucketTitle(period, bucket)}</span>
                      </th>
                      {scored.flatMap((m) => {
                        const completion = cell && cell[m].due > 0 ? cell[m].completion : null;
                        const compliance = cell && cell[m].due > 0 ? cell[m].compliance : null;
                        return [
                          <td key={`${m}-c`} className={cn('border-b border-l border-border/40 px-2 py-1.5 text-right tabular-nums', TONE_TEXT[toneOf(completion)])}>{cellPct(completion)}</td>,
                          <td key={`${m}-q`} className={cn('border-b border-border/40 px-2 py-1.5 text-right tabular-nums', TONE_TEXT[toneOf(compliance)])}>{cellPct(compliance)}</td>,
                        ];
                      })}
                      {canZoom && (
                        <td className="border-b border-l border-border/40 px-1 py-0.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              onZoom(bucket);
                              onClose();
                            }}
                            aria-label={`Zoom the page to ${bucketTitle(period, bucket)}`}
                            title="Zoom the page to this period"
                            className="flex size-8 items-center justify-center rounded-md text-text-muted outline-none cursor-pointer hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/50 pointer-coarse:size-11"
                          >
                            <ZoomIn size={14} aria-hidden="true" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {hiddenRows > 0 && (
            <p className="t-meta font-medium text-text-muted">
              {hiddenRows} {hiddenRows === 1 ? period : `${period}s`} with nothing due {hiddenRows === 1 ? 'is' : 'are'} left out. A dash means nothing was due for that module.
            </p>
          )}
          </>
        )}
      </section>
    </div>
  );
};

export const BiDetailDialog = ({ detail, win, matrixParams, onClose, onDrill, onZoom, allowZoom = true }: BiDetailDialogProps) => {
  const query = useBiMatrix(detail ? matrixParams : null);
  const matrix = query.data;

  const buildRows = (): { rows: TableRows; count: number } => {
    if (!detail) return { rows: [], count: 0 };
    const w = detail.row.whole;
    const summaryHead = ['Module', 'Due', 'Done', 'Late', `${SCORE_LABEL.completion} %`, `${SCORE_LABEL.compliance} %`, `${SCORE_LABEL.onTime} %`, 'Score %'];
    const summary: (string | number | null)[][] = BI_MODULES.map((m) => {
      const b = w[m];
      return [MODULE_LABEL[m], b.due, b.done, b.late, exportPct(b.completion), exportPct(b.compliance), exportPct(b.onTime), exportPct(b.score)];
    });
    summary.push(['All modules', w.totalDue, null, null, null, null, null, exportPct(w.overall)]);

    const cells = matrix ? (detail.row.id === 'total' ? matrix.total.cells : matrix.rows.find((r) => r.id === detail.row.id)?.cells ?? []) : [];
    const breakdown: (string | number | null)[][] = [];
    if (matrix && cells.length) {
      breakdown.push([], [
        `By ${matrix.period}`,
        ...BI_MODULES.flatMap((m) => [`${MODULE_LABEL[m]} ${SCORE_LABEL.completion.toLowerCase()} %`, `${MODULE_LABEL[m]} ${SCORE_LABEL.compliance.toLowerCase()} %`]),
      ]);
      cells.forEach((cell, i) => {
        const bucket = matrix.buckets[i];
        if (!bucket) return;
        breakdown.push([
          bucketTitle(matrix.period, bucket),
          ...BI_MODULES.flatMap((m) => (cell && cell[m].due > 0 ? [exportPct(cell[m].completion), exportPct(cell[m].compliance)] : [null, null])),
        ]);
      });
    }
    return { rows: [summaryHead, ...summary, ...breakdown], count: summary.length + Math.max(0, breakdown.length - 2) };
  };

  const targets = detail ? drillTargets(detail.row) : [];

  return (
    <Modal
      open={!!detail}
      onClose={onClose}
      draggable
      size="3xl"
      icon={<ListTree className="h-5 w-5" />}
      title={detail?.row.name ?? ''}
      description={detail ? detailSubtitle(detail.row, win.label) : undefined}
      bodyClassName="max-h-[75dvh] overflow-y-auto"
      footer={detail && (
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {targets.map((t) => (
              <Button
                key={t.view}
                type="button"
                size="sm"
                variant="outline"
                className="pointer-coarse:min-h-11"
                onClick={() => {
                  onClose();
                  onDrill(detail.row, t.view);
                }}
              >
                {t.label}
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            ))}
          </div>
          <ExportMenu
              labelOnPhone
              aria-label={`Export ${detail.row.name}`}
              filename={`overview-${slug(detail.row.name)}`}
              sheetName="Overview"
              title={exportTitle({ what: `Overview, ${detail.row.name}`, from: win.from, to: win.to, period: win.label })}
              getRows={buildRows}
            />
        </div>
      )}
    >
      {detail && <Body detail={detail} win={win} matrixParams={matrixParams} onClose={onClose} onDrill={onDrill} onZoom={onZoom} allowZoom={allowZoom} />}
    </Modal>
  );
};
