import type { ExplorerBlock, ExplorerResponse, ExplorerRow, ExplorerView } from '../../api/scores';
import type { ExportTable } from '../../components';
import { exportPct, type ReportSheet, type TableRows } from '../../lib/exportTable';
import { MODULE_LABEL, SCORE_LABEL, howCalculated, type ScoreFigure, type ScoreModule } from '../../lib/scoreLabels';
import { NAME_HEAD, VIEW_LABEL, rankById, sortRows } from './scoresDisplay';

type Cell = string | number | null;
interface Column<T> { label: string; cell: (source: T) => Cell }

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (values: readonly (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? round1(known.reduce((a, b) => a + b, 0) / known.length) : null;
};

/** Work handed in on time counts at once, also while it waits for approval, so on time and late always add up to done. */
export const finishedOnTime = (b: Pick<ExplorerBlock, 'done' | 'late'>): number => b.done - b.late;

/** The figures every kind of work has, in the order the report reads: what fell due, how it ended, then the percentages. */
const COUNTS: readonly Column<ExplorerBlock>[] = [
  { label: SCORE_LABEL.due, cell: (b) => b.due },
  { label: SCORE_LABEL.done, cell: (b) => b.done },
  { label: SCORE_LABEL.onTime, cell: finishedOnTime },
  { label: SCORE_LABEL.late, cell: (b) => b.late },
  { label: SCORE_LABEL.notDone, cell: (b) => b.notDone },
  { label: 'Still open', cell: (b) => b.open },
];
const PERCENTS: readonly Column<ExplorerBlock>[] = [
  { label: `${SCORE_LABEL.completion} %`, cell: (b) => exportPct(b.completion) },
  { label: `${SCORE_LABEL.compliance} %`, cell: (b) => exportPct(b.compliance) },
  { label: `${SCORE_LABEL.onTime} %`, cell: (b) => exportPct(b.onTimeOfFinishedPct) },
  { label: `${SCORE_LABEL.score} %`, cell: (b) => exportPct(b.score) },
];

/** What only one kind of work has. */
const OWN_FIGURES: Record<ScoreModule, readonly Column<ExplorerRow>[]> = {
  checklist: [
    { label: 'Questions due', cell: (r) => r.checklist.questionsDue },
    { label: 'Questions answered', cell: (r) => r.checklist.questionsDone },
    { label: 'Questions not answered', cell: (r) => round1(Math.max(0, r.checklist.questionsDue - r.checklist.questionsDone)) },
    { label: 'Answers checked', cell: (r) => r.checklist.answersChecked },
    { label: 'Answers right', cell: (r) => r.checklist.answersRight },
    { label: 'Checklists approved', cell: (r) => r.checklist.approved },
  ],
  ticket: [{ label: 'Tickets sent back or reopened', cell: (r) => r.ticket.reopened }],
  delegation: [{ label: 'Delegations overdue', cell: (r) => r.delegation.overdue }],
};

const columnsFor = (m: ScoreModule): Column<ExplorerRow>[] => [
  ...[...COUNTS, ...PERCENTS].map(({ label, cell }) => ({ label: `${MODULE_LABEL[m]} ${label.toLowerCase()}`, cell: (r: ExplorerRow) => cell(r[m]) })),
  ...OWN_FIGURES[m],
];

const statusOf = (r: ExplorerRow) => (r.left ? 'Left' : r.inactive ? 'Inactive' : '');

/** One line per row of a view with every figure it has, and the total last when there is one. */
export const exportRowsFor = (view: ExplorerView, rows: readonly ExplorerRow[], modules: readonly ScoreModule[], total?: ExplorerRow): TableRows => {
  const ranks = rankById(rows);
  const columns: Column<ExplorerRow>[] = [
    { label: NAME_HEAD[view], cell: (r) => (r === total ? 'Total' : r.name) },
    ...(view === 'person' ? [{ label: 'Department', cell: (r: ExplorerRow) => r.departmentName ?? '' }] : []),
    { label: 'Rank', cell: (r) => ranks.get(r.id) ?? null },
    { label: `${SCORE_LABEL.overall} %`, cell: (r) => exportPct(r.overall) },
    { label: 'All work due', cell: (r) => r.totalDue },
    ...modules.flatMap(columnsFor),
    { label: 'Checklists shared with others', cell: (r) => r.shared.runsSharedWithOthers },
    { label: 'Status', cell: statusOf },
  ];
  return [columns.map((c) => c.label), ...[...rows, ...(total ? [total] : [])].map((r) => columns.map((c) => c.cell(r)))];
};

/** The headline: every kind of work on one line each, then the figures that belong to one kind only. */
export const summaryRows = (total: ExplorerRow, modules: readonly ScoreModule[]): TableRows => {
  const active = modules.map((m) => total[m]).filter((b) => b.due > 0);
  const overall: Cell[] = [
    'Overall',
    exportPct(total.overall),
    mean(active.map((b) => b.completion)),
    mean(active.map((b) => b.compliance)),
    mean(active.map((b) => b.onTimeOfFinishedPct)),
    ...COUNTS.map(({ cell }) => modules.reduce((sum, m) => sum + Number(cell(total[m])), 0)),
  ];
  const [completion, compliance, onTime, score] = PERCENTS;
  const percents = [score, completion, compliance, onTime];
  return [
    ['Work', ...percents.map((c) => c.label), ...COUNTS.map((c) => c.label)],
    ...(modules.length > 1 ? [overall] : []),
    ...modules.map((m) => [MODULE_LABEL[m], ...[...percents, ...COUNTS].map((c) => c.cell(total[m]))]),
    [],
    ['More figures', 'Count'],
    ...modules.flatMap((m) => OWN_FIGURES[m].map((c) => [c.label, c.cell(total)])),
  ];
};

const EXPLAINED: readonly ScoreFigure[] = ['completion', 'compliance', 'onTime'];

const howRows = (modules: readonly ScoreModule[]): TableRows => {
  const line = (figure: ScoreFigure, module?: ScoreModule) => {
    const how = howCalculated(figure, module);
    return [SCORE_LABEL[figure], module ? MODULE_LABEL[module] : 'All work', how.counted, how.dividedBy, how.leftOut];
  };
  return [
    ['Figure', 'Work', 'Counted', 'Divided by', 'Left out'],
    line('overall'),
    ...modules.flatMap((m) => EXPLAINED.map((figure) => line(figure, m))),
  ];
};

/** A row as one kind of work sees it: ranked, scored and counted on that alone. */
export const onlyModule = (row: ExplorerRow, module: ScoreModule): ExplorerRow => ({ ...row, overall: row[module].score, totalDue: row[module].due });

const listSheet = ({ view, rows, total }: ScoreReportSection, modules: readonly ScoreModule[]): ReportSheet => ({
  name: VIEW_LABEL[view],
  rows: view === 'checklist' ? exportRowsFor(view, rows, ['checklist'], onlyModule(total, 'checklist')) : exportRowsFor(view, rows, modules, total),
  freezeFirstColumn: true,
});

/** One list of the report. Its own total goes under it, as a list can cover more than the headline does. */
export interface ScoreReportSection { view: ExplorerView; rows: readonly ExplorerRow[]; total: ExplorerRow }

/** A whole view as a report list: best first, only rows with work due, narrowed to one kind of work when the page is. */
export const sectionOf = (data: ExplorerResponse, module?: ScoreModule): ScoreReportSection => {
  const narrow = (row: ExplorerRow) => (module ? onlyModule(row, module) : row);
  const everyone = data.view === 'person' && data.unassigned ? [...data.rows, data.unassigned] : data.rows;
  return { view: data.view, rows: sortRows(everyone.map(narrow).filter((r) => r.totalDue > 0), 'overall', false), total: narrow(data.total) };
};

export interface ScoreReport {
  total: ExplorerRow;
  modules: readonly ScoreModule[];
  sections: readonly ScoreReportSection[];
}

/** The full score report: a summary, one sheet per list, and how each figure is worked out. */
export const scoreReport = ({ total, modules, sections }: ScoreReport): Extract<ExportTable, { sheets: unknown }> => {
  // By module, the summary already has one line per module.
  const lists = sections.filter((s) => s.view !== 'module' && s.rows.length > 0);
  const sheets: ReportSheet[] = [
    { name: 'Summary', rows: summaryRows(total, modules) },
    ...lists.map((list) => listSheet(list, modules)),
    { name: 'How it is calculated', rows: howRows(modules), wrap: true },
  ];
  return { sheets, count: lists.reduce((n, s) => n + s.rows.length, 0) || modules.length };
};
