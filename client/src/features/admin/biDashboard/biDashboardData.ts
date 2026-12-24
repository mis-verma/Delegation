import type { ExplorerBlock, ExplorerRow, MatrixPeriod } from '../../../api/scores';
import type { ScoreModule } from '../../../lib/scoreLabels';
import { FAIR_FROM, GOOD_FROM } from '../../../lib/scoreBands';

export const MODULES: readonly ScoreModule[] = ['checklist', 'ticket', 'delegation'];

/** The module switch: every module together, or one on its own. */
export type BiModule = 'all' | ScoreModule;

const BI_MODULES: readonly BiModule[] = ['all', ...MODULES];

export const parseModule = (value: string | null): BiModule => BI_MODULES.find((m) => m === value) ?? 'all';

/** Modules a card draws for the switch's choice. */
export const MODULES_FOR: Record<BiModule, readonly ScoreModule[]> = {
  all: MODULES,
  checklist: ['checklist'],
  ticket: ['ticket'],
  delegation: ['delegation'],
};

interface Measure { score: number | null; due: number }

const blockMeasure = (m: ScoreModule) => (r: ExplorerRow): Measure => ({ score: r[m].score, due: r[m].due });

/** The score and due count a row is ranked on for the switch's choice. */
export const MEASURE: Record<BiModule, (r: ExplorerRow) => Measure> = {
  all: (r) => ({ score: r.overall, due: r.totalDue }),
  checklist: blockMeasure('checklist'),
  ticket: blockMeasure('ticket'),
  delegation: blockMeasure('delegation'),
};

export const MODULE_COLOR: Record<ScoreModule, string> = {
  checklist: 'var(--color-score-checklist)',
  ticket: 'var(--color-score-ticket)',
  delegation: 'var(--color-score-delegation)',
};

/** The overall score's series colour, next to MODULE_COLOR in every score chart. */
export const OVERALL_COLOR = 'var(--color-score-overall)';

const DAY_MS = 86_400_000;
const spanDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;

/** Days for a month or less, weeks up to a quarter, months beyond. */
export const trendPeriodFor = (from: string, to: string): MatrixPeriod => {
  const days = spanDays(from, to);
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
};

/** Finished on time, counting work handed in on time that still waits for approval, so the outcomes add up to what was due. */
const onTimeOf = (block: ExplorerBlock) => block.done - block.late;

export interface Outcome { onTime: number; late: number; notDone: number; open: number; due: number }

/** Where every due item ended up, the same four buckets for each module. */
export const outcomeOf = (block: ExplorerBlock): Outcome => ({
  onTime: onTimeOf(block),
  late: block.late,
  notDone: block.notDone,
  open: block.open,
  due: block.due,
});

export const delta = (now: number | null | undefined, before: number | null | undefined): number | null =>
  now == null || before == null ? null : Math.round((now - before) * 10) / 10;

export interface RankRow { id: string; name: string; score: number; due: number; meta?: string }

/** Rows with work in the window, best first, on the chosen module. Rows the server marks unrankable, and people who left, are left out. */
export const rankRows = (rows: readonly ExplorerRow[], meta?: (row: ExplorerRow) => string | undefined, module: BiModule = 'all'): RankRow[] =>
  rows
    .filter((r) => r.rankable && !r.left && !r.inactive)
    .map((r) => ({ row: r, ...MEASURE[module](r) }))
    .filter((m): m is { row: ExplorerRow; score: number; due: number } => m.score != null && m.due > 0)
    .map(({ row, score, due }) => ({ id: row.id, name: row.name, score, due, meta: meta?.(row) }))
    .sort((a, b) => b.score - a.score || b.due - a.due || a.name.localeCompare(b.name));

/** How many rows had any work due in the window, on the chosen module. */
export const withWork = (rows: readonly ExplorerRow[] | undefined, module: BiModule = 'all') => (rows ?? []).filter((r) => MEASURE[module](r).due > 0).length;

/** Best and weakest few, with no row in both lists when there are only a handful. */
export const splitRank = (rows: readonly RankRow[], size: number) => {
  const top = rows.slice(0, size);
  const bottom = rows.slice(Math.max(size, rows.length - size)).reverse();
  return { top, bottom };
};

export type PillTone = 'good' | 'fair' | 'bad' | 'neutral' | 'brand';

/** The app's score bands (lib/scoreBands): green from GOOD_FROM, red under FAIR_FROM, amber in between, grey with no score. */
export const pillToneFor = (score: number | null | undefined): PillTone => {
  if (score == null) return 'neutral';
  if (score >= GOOD_FROM) return 'good';
  return score < FAIR_FROM ? 'bad' : 'fair';
};

export const scoreTone = (score: number | null | undefined) => {
  if (score == null) return 'text-text-muted';
  if (score >= GOOD_FROM) return 'text-success';
  if (score >= FAIR_FROM) return 'text-gold-deep dark:text-gold';
  return 'text-danger';
};

/** A score's band as a colour value for SVG rings, on the same bands as pillToneFor. */
export const scoreColor = (score: number | null | undefined) => {
  if (score == null) return 'var(--color-border)';
  return score >= GOOD_FROM ? 'var(--color-success)' : score >= FAIR_FROM ? 'var(--color-gold)' : 'var(--color-danger)';
};

export interface Option { value: string; label: string }

/** People with work in the window, for the person picker: name first, their department as the hint. */
export const personOptions = (rows: readonly ExplorerRow[] | undefined) =>
  (rows ?? [])
    .filter((r) => r.totalDue > 0 && !r.inactive)
    .map((r) => ({ value: r.id, label: r.name, hint: r.departmentName || undefined }))
    .sort((a, b) => a.label.localeCompare(b.label));
