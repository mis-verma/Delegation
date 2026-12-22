import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarPlus, CheckCircle2, Info, type LucideIcon } from 'lucide-react';
import { Button, DatePicker, Modal } from '../../../components';
import type { ChecklistExhibitionReset, ExhibitionRange } from '../../../api/checklistDefinitions';
import type { ChecklistInstance } from '../../../api/checklistInstances';
import { cn } from '@/lib/utils';
import { useStartNextExhibitionMutation } from '../hook';
import { orgDayKey } from '../orgTime';
import { parseDateStr, toDateStr } from './builder/scheduleDates';
import { EXHIBITION_RESET_COPY } from './builder/exhibitionReset';

interface NextExhibitionDialogProps {
  open: boolean;
  onClose: () => void;
  definitionId: string;
  ranges: ExhibitionRange[];
  reset: ChecklistExhibitionReset;
  /** This checklist's recent runs, to show how far the running exhibition got before it is closed. */
  runs: ChecklistInstance[];
  storeNameById: Map<string, string> | null;
}

type Tone = 'info' | 'done' | 'open';
const TONE: Record<Tone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: 'border-border/60 bg-surface-hover/40', icon: 'text-text-muted', Icon: Info },
  done: { box: 'border-success/30 bg-success/10', icon: 'text-success', Icon: CheckCircle2 },
  open: { box: 'border-warning/30 bg-warning/10', icon: 'text-warning', Icon: AlertTriangle },
};
const SHOWN_OPEN_RUNS = 3;

const progressOf = (run: ChecklistInstance) => {
  const done = run.items.filter((i) => i.isDone).length;
  const submitted = run.verificationStatus === 'PENDING_APPROVAL' || run.verificationStatus === 'APPROVED';
  return { done, total: run.items.length, open: !submitted && done < run.items.length };
};

const FIELD = 'field-box min-w-0';
const LABEL = 't-label';
const DAY_MS = 24 * 60 * 60 * 1000;

const shiftKey = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const dayLabel = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const placeOf = (r: ExhibitionRange) => [r.location, r.venue].filter(Boolean).join(', ');

// Ends the running exhibition yesterday and starts a new one today, so the next checklist begins fresh.
export const NextExhibitionDialog = ({ open, onClose, definitionId, ranges, reset, runs, storeNameById }: NextExhibitionDialogProps) => {
  // Read once when the dialog opens; it is mounted only while open.
  const [today] = useState(() => orgDayKey(Date.now()));
  const current = useMemo(() => ranges.find((r) => r.start <= today && today <= r.end) ?? null, [ranges, today]);
  const nextPlanned = useMemo(() => ranges.filter((r) => r.start > today).sort((a, b) => a.start.localeCompare(b.start))[0] ?? null, [ranges, today]);
  const [end, setEnd] = useState(today);
  const [location, setLocation] = useState('');
  const [venue, setVenue] = useState('');
  const [venueClass, setVenueClass] = useState('');
  const mutation = useStartNextExhibitionMutation();

  const startedToday = current?.start === today;
  const daily = reset === 'DAILY';
  const openRuns = useMemo(() => (current && !startedToday && !daily
    ? runs.filter((r) => r.periodKey === current.start).map((r) => ({ run: r, ...progressOf(r) })).filter((r) => r.open)
    : []), [runs, current, startedToday, daily]);
  const where = current ? placeOf(current) : '';
  const yesterday = dayLabel(shiftKey(today, -1));
  const tone: Tone = !current || startedToday || daily ? 'info' : openRuns.length ? 'open' : 'done';
  const { box, icon, Icon } = TONE[tone];
  const infoText = [
    !current && 'No exhibition is running today. This adds a new one to the roster.',
    startedToday && 'An exhibition already started today.',
    `${where ? `The exhibition at ${where}` : 'The running exhibition'} closes as of ${yesterday}. Its daily checklists stay in history, and today's carries on under the new one.`,
  ].find(Boolean) as string;
  const problem = startedToday
    ? 'This exhibition started today. Change its dates in the builder instead.'
    : !end
      ? 'Pick the last day.'
      : end < today
        ? "The last day can't be before today."
        : nextPlanned && end >= nextPlanned.start
          ? `The next planned exhibition starts ${dayLabel(nextPlanned.start)}. Pick a last day before it.`
          : null;

  const submit = () => {
    if (problem || mutation.isPending) return;
    mutation.mutate(
      { id: definitionId, end, location: location.trim() || undefined, venue: venue.trim() || undefined, venueClass: venueClass.trim() || undefined },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      icon={<CalendarPlus className="size-5" />}
      title="Start next exhibition"
      description={`Starts today, ${dayLabel(today)}. ${EXHIBITION_RESET_COPY[reset].startNext}`}
      dirty={!!(location || venue || venueClass)}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
          <Button variant="ghost" onClick={onClose} className="w-full sm:w-auto pointer-coarse:h-11">Cancel</Button>
          <Button onClick={submit} disabled={!!problem} isLoading={mutation.isPending} className="w-full sm:w-auto pointer-coarse:h-11">
            Start today
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className={cn('flex items-start gap-2 rounded-xl border p-3', box)}>
          <Icon size={16} className={cn('mt-0.5 shrink-0', icon)} aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-1.5 t-meta font-display leading-snug text-text-secondary">
            {tone === 'info' && (
              <p>{infoText}</p>
            )}
            {tone === 'done' && (
              <p>
                <span className="font-semibold text-text">All done{where ? ` at ${where}` : ''}.</span> Its checklist closes as of {yesterday} and stays in history.
              </p>
            )}
            {tone === 'open' && (
              <>
                <p className="font-semibold text-text">
                  {openRuns.length === 1 ? 'The running exhibition checklist is not finished yet.' : `${openRuns.length} checklists of the running exhibition are not finished yet.`}
                </p>
                <ul className="flex flex-col gap-0.5">
                  {openRuns.slice(0, SHOWN_OPEN_RUNS).map(({ run, done, total }) => (
                    <li key={run.id} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">{storeNameById?.get(run.storeId) || where || 'This exhibition'}</span>
                      <span className="shrink-0 tabular-nums font-semibold text-text">{done} of {total} done</span>
                    </li>
                  ))}
                  {openRuns.length > SHOWN_OPEN_RUNS && <li>and {openRuns.length - SHOWN_OPEN_RUNS} more</li>}
                </ul>
                <p>Starting now closes {openRuns.length === 1 ? 'it' : 'them'} as of {yesterday}, and open items count as missed. A quick finish first keeps the score clean.</p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>Last day</span>
          <DatePicker
            value={parseDateStr(end)}
            onChange={(d) => setEnd(d ? toDateStr(d) : '')}
            minDate={parseDateStr(today) ?? undefined}
            placeholder="Last day"
            className="w-full"
            disabled={startedToday}
            hideQuickPicks
          />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_5.5rem]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="next-exhibition-location" className={LABEL}>Location</label>
            <input id="next-exhibition-location" className={FIELD} value={location} maxLength={80} placeholder="Optional" disabled={startedToday} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="col-span-2 row-start-2 flex flex-col gap-1.5 sm:col-span-1 sm:row-start-auto">
            <label htmlFor="next-exhibition-venue" className={LABEL}>Venue</label>
            <input id="next-exhibition-venue" className={FIELD} value={venue} maxLength={120} placeholder="Optional" disabled={startedToday} onChange={(e) => setVenue(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="next-exhibition-class" className={LABEL}>Class</label>
            <input id="next-exhibition-class" className={cn(FIELD, 'text-center')} value={venueClass} maxLength={10} placeholder="A, B, C" disabled={startedToday} onChange={(e) => setVenueClass(e.target.value)} />
          </div>
        </div>

        {problem && end && <p role="alert" className="t-meta font-display font-medium text-danger">{problem}</p>}
        <p className="t-meta font-display text-text-muted">Every exhibition checklist on these stores moves to the new exhibition too.</p>
      </div>
    </Modal>
  );
};
