import { useMemo } from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Button, DatePicker, Input } from '../../../../components';
import { parseDateStr, toDateStr } from './scheduleDates';
import { BLANK_EXHIBITION, MAX_EXHIBITIONS, formatRangeDays, rosterRowProblems, rosterRunDays, type ExhibitionDraft } from './exhibitionRange';
import { BuilderField as Field } from './BuilderSection';

interface ExhibitionRosterProps {
  rows: ExhibitionDraft[];
  onChange: (rows: ExhibitionDraft[]) => void;
  activeWeekdays: number[];
}

/** The roster of exhibitions one checklist runs on: where, which class, and which days. */
export const ExhibitionRoster = ({ rows, onChange, activeWeekdays }: ExhibitionRosterProps) => {
  const problems = useMemo(() => rosterRowProblems(rows), [rows]);
  const runDays = useMemo(() => rosterRunDays(rows, activeWeekdays), [rows, activeWeekdays]);
  const patch = (index: number, change: Partial<ExhibitionDraft>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  return (
    <div className="flex flex-col gap-3" aria-label="Exhibition roster">
      <ol className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const problem = problems[index];
          const title = [row.location.trim(), row.venue.trim()].filter(Boolean).join(' · ');
          return (
            <li key={index} className="flex flex-col gap-3 rounded-xl border border-border/60 bg-surface-hover/40 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-800 t-meta font-display font-bold tabular-nums text-white" aria-hidden="true">{index + 1}</span>
                  <span className="min-w-0 line-clamp-1 break-all t-card font-display font-bold text-text">{title || `Exhibition ${index + 1}`}</span>
                  {row.venueClass.trim() && (
                    <span className="shrink-0 rounded-md border border-border/60 bg-surface px-1.5 py-0.5 t-meta font-display font-semibold text-text-secondary">Class {row.venueClass.trim()}</span>
                  )}
                  {!problem && <span className="hidden shrink-0 t-meta font-display font-medium tabular-nums text-text-muted sm:inline">{formatRangeDays(row.start, row.end)}</span>}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove exhibition ${index + 1}`}
                  onClick={() => onChange(rows.filter((_, i) => i !== index))}
                  className="size-8 shrink-0 p-0 pointer-coarse:size-11"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </Button>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_5.5rem]">
                <Input label="Location" value={row.location} maxLength={80} placeholder="Manali" onChange={(e) => patch(index, { location: e.target.value })} />
                <Input label="Venue" containerClassName="order-3 col-span-2 sm:order-2 sm:col-span-1" value={row.venue} maxLength={120} placeholder="Hotel Kunzum Hptdc" onChange={(e) => patch(index, { venue: e.target.value })} />
                <Input label="Class" containerClassName="order-2 sm:order-3" value={row.venueClass} maxLength={10} placeholder="A" onChange={(e) => patch(index, { venueClass: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="First day">
                  <DatePicker
                    value={parseDateStr(row.start)}
                    onChange={(d) => {
                      const start = d ? toDateStr(d) : '';
                      patch(index, { start, ...(start && row.end && row.end < start ? { end: start } : {}) });
                    }}
                    placeholder="Pick the first day"
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </Field>
                <Field label="Last day">
                  <DatePicker
                    value={parseDateStr(row.end)}
                    onChange={(d) => patch(index, { end: d ? toDateStr(d) : '' })}
                    minDate={parseDateStr(row.start) ?? undefined}
                    placeholder="Pick the last day"
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </Field>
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" disabled={rows.length >= MAX_EXHIBITIONS} onClick={() => onChange([...rows, { ...BLANK_EXHIBITION }])}>
          <Plus size={14} aria-hidden="true" />
          Add exhibition
        </Button>
        <span className="t-meta font-display font-semibold text-text-secondary">
          {rows.length} {rows.length === 1 ? 'exhibition' : 'exhibitions'}
          <span className="font-medium text-text-muted"> · {runDays} run {runDays === 1 ? 'day' : 'days'}</span>
        </span>
      </div>
    </div>
  );
};
