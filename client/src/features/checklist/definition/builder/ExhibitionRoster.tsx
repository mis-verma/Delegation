import { useMemo, useState } from 'react';
import { AlertCircle, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { Button, DatePicker } from '../../../../components';
import { cn } from '@/lib/utils';
import { parseDateStr, toDateStr } from './scheduleDates';
import { BLANK_EXHIBITION, MAX_EXHIBITIONS, rosterRowProblems, rosterRunDays, type ExhibitionDraft } from './exhibitionRange';
import { parseRosterText } from './rosterPaste';

interface ExhibitionRosterProps {
  rows: ExhibitionDraft[];
  onChange: (rows: ExhibitionDraft[]) => void;
  activeWeekdays: number[];
}

// One line per exhibition from sm up, three short lines on a phone. Column titles sit above the list, not in every row.
const ROW_GRID = 'grid grid-cols-[1.75rem_minmax(0,1fr)_4rem_2rem] items-center gap-x-2 gap-y-2 sm:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1.4fr)_4rem_9rem_9rem_2rem]';
const FIELD = 'h-9 w-full min-w-0 rounded-lg border border-border/70 bg-surface px-2.5 text-sm font-medium text-text outline-none transition-[border-color,box-shadow] duration-200 ease-out placeholder:text-text-light hover:border-border-hover focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:h-11';
const DATE_TRIGGER = 'h-9 rounded-lg px-2 pointer-coarse:h-11';

const Heading = ({ children, className }: { children: string; className?: string }) => (
  <span className={cn('t-meta font-display font-semibold text-text-secondary', className)}>{children}</span>
);

/** The roster of exhibitions one checklist runs on: where, which class, and which days. */
export const ExhibitionRoster = ({ rows, onChange, activeWeekdays }: ExhibitionRosterProps) => {
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const problems = useMemo(() => rosterRowProblems(rows), [rows]);
  const runDays = useMemo(() => rosterRunDays(rows, activeWeekdays), [rows, activeWeekdays]);
  const preview = useMemo(() => parseRosterText(pasted, Number(year) || new Date().getFullYear()), [pasted, year]);
  const patch = (index: number, change: Partial<ExhibitionDraft>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  const addPasted = () => {
    const filled = rows.filter((r) => r.start || r.end || r.location.trim() || r.venue.trim() || r.venueClass.trim());
    onChange([...filled, ...preview.rows].slice(0, MAX_EXHIBITIONS));
    setPasted('');
    setPasting(false);
  };

  return (
    <div className="flex flex-col gap-3" aria-label="Exhibition roster">
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border/60">
          <div className={cn(ROW_GRID, 'hidden border-b border-border/60 bg-surface-hover/50 px-3 py-1.5 sm:grid')} aria-hidden="true">
            <span />
            <Heading>Location</Heading>
            <Heading>Venue</Heading>
            <Heading>Class</Heading>
            <Heading>First day</Heading>
            <Heading>Last day</Heading>
            <span />
          </div>
          <ol className="flex flex-col divide-y divide-border/60">
            {rows.map((row, index) => {
              const problem = problems[index];
              return (
                <li key={index} className="flex animate-in flex-col gap-1.5 px-3 py-2.5 duration-200 ease-out fade-in slide-in-from-bottom-1 motion-reduce:animate-none transition-colors hover:bg-surface-hover/40 sm:py-2">
                  <div className={ROW_GRID}>
                    <span className="order-1 flex size-7 items-center justify-center rounded-lg bg-primary-500/10 ring-1 ring-primary-500/20 t-meta font-display font-bold tabular-nums text-primary-800 dark:text-primary-200" aria-hidden="true">{index + 1}</span>
                    <input aria-label={`Exhibition ${index + 1} location`} className={cn(FIELD, 'order-2')} value={row.location} maxLength={80} placeholder="Location" onChange={(e) => patch(index, { location: e.target.value })} />
                    <input aria-label={`Exhibition ${index + 1} venue`} className={cn(FIELD, 'order-5 col-span-full sm:order-3 sm:col-span-1')} value={row.venue} maxLength={120} placeholder="Venue" onChange={(e) => patch(index, { venue: e.target.value })} />
                    <input aria-label={`Exhibition ${index + 1} class`} className={cn(FIELD, 'order-3 text-center sm:order-4')} value={row.venueClass} maxLength={10} placeholder="Class" onChange={(e) => patch(index, { venueClass: e.target.value })} />
                    <div className="order-6 col-span-full grid grid-cols-2 gap-2 sm:contents">
                      <div className="order-5 min-w-0" aria-label={`Exhibition ${index + 1} first day`}>
                        <DatePicker
                          value={parseDateStr(row.start)}
                          onChange={(d) => {
                            const start = d ? toDateStr(d) : '';
                            patch(index, { start, ...(start && row.end && row.end < start ? { end: start } : {}) });
                          }}
                          placeholder="First day"
                          className="w-full"
                          triggerClassName={DATE_TRIGGER}
                          hideQuickPicks
                        />
                      </div>
                      <div className="order-6 min-w-0" aria-label={`Exhibition ${index + 1} last day`}>
                        <DatePicker
                          value={parseDateStr(row.end)}
                          onChange={(d) => patch(index, { end: d ? toDateStr(d) : '' })}
                          minDate={parseDateStr(row.start) ?? undefined}
                          placeholder="Last day"
                          className="w-full"
                          triggerClassName={DATE_TRIGGER}
                          hideQuickPicks
                        />
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove exhibition ${index + 1}`}
                      onClick={() => onChange(rows.filter((_, i) => i !== index))}
                      className="order-4 size-8 shrink-0 p-0 text-text-muted transition-colors duration-200 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-danger/30 pointer-coarse:size-11 sm:order-7"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </Button>
                  </div>
                  {problem && (
                    <p className="flex items-start gap-1.5 t-meta font-display font-medium text-danger">
                      <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0">{problem}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {pasting && (
        <div className="flex animate-in flex-col gap-2 rounded-xl border border-border/60 bg-surface-hover/40 p-3 duration-200 ease-out fade-in slide-in-from-bottom-1 motion-reduce:animate-none">
          <label htmlFor="roster-paste" className="t-meta font-display font-semibold text-text-secondary">
            Paste the roster: Location, Venue, Class and Dates (like 2-5 Dec), one exhibition per line
          </label>
          <textarea
            id="roster-paste"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={4}
            placeholder={'Manali\tHotel Kunzum Hptdc\tA\t8-11 Dec'}
            className="w-full resize-y rounded-lg border border-border/70 bg-surface p-2.5 text-sm font-medium text-text outline-none transition-colors duration-150 placeholder:text-text-light hover:border-border-hover focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-1.5 t-meta font-display font-semibold text-text-secondary">
              Year
              <input
                inputMode="numeric"
                value={year}
                maxLength={4}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
                className={cn(FIELD, 'w-20 text-center')}
              />
            </label>
            <span className={cn('min-w-0 flex-1 t-meta font-display font-medium', preview.rows.length ? 'text-text-secondary' : 'text-text-muted')}>
              {pasted.trim()
                ? `${preview.rows.length} ${preview.rows.length === 1 ? 'exhibition' : 'exhibitions'} found${preview.skipped.length ? `, ${preview.skipped.length} ${preview.skipped.length === 1 ? 'line' : 'lines'} skipped` : ''}`
                : 'Copy the rows from your sheet and paste them here.'}
            </span>
          </div>
          {preview.skipped.map((s) => (
            <p key={s.line} className="flex items-start gap-1.5 t-meta font-display font-medium text-danger">
              <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0">Line {s.line}: {s.reason}</span>
            </p>
          ))}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => { setPasting(false); setPasted(''); }}>Cancel</Button>
            <Button size="sm" disabled={preview.rows.length === 0} onClick={addPasted}>
              Add {preview.rows.length || ''} {preview.rows.length === 1 ? 'exhibition' : 'exhibitions'}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={rows.length >= MAX_EXHIBITIONS} onClick={() => onChange([...rows, { ...BLANK_EXHIBITION }])}>
            <Plus size={14} aria-hidden="true" />
            Add exhibition
          </Button>
          <Button variant="outline" size="sm" aria-expanded={pasting} onClick={() => setPasting((v) => !v)}>
            <ClipboardPaste size={14} aria-hidden="true" />
            Paste roster
          </Button>
        </div>
        <span className="rounded-lg border border-border/60 bg-surface-hover/50 px-2.5 py-1 t-meta font-display font-semibold tabular-nums text-text-secondary">
          {rows.length} {rows.length === 1 ? 'exhibition' : 'exhibitions'}
          <span className="font-medium text-text-muted"> · {runDays} run {runDays === 1 ? 'day' : 'days'}</span>
        </span>
      </div>
    </div>
  );
};
