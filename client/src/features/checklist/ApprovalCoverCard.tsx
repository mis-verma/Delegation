import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarClock, CalendarOff, Info, Plus, UserCheck, UserMinus, X } from 'lucide-react';
import { Button, Collapse, Combobox, DateRangePicker, InlineError, Input, NoticeBanner, Skeleton, StatePill, type ComboboxOption, type DateRangeValue, type StatePillTone } from '../../components';
import { ROLE_LABEL } from '../admin/roleBadge';
import { endOfDay } from '../../lib/dateRange';
import { useAuth } from '../../context/AuthContext';
import { BuilderField } from './definition/builder/BuilderSection';
import { formatDate } from './checklistDisplay';
import { awayWarning, clashingAway } from './coverAway';
import { useApprovalCoverQuery, useCoverPeopleQuery, useStartApprovalCoverMutation, useStopApprovalCoverMutation } from './useApprovalCover';
import type { ApprovalCoverRow, CoverPerson } from '../../api/approvalCover';

const COVER_ROLES = new Set(['ADMIN', 'PC', 'MANAGER', 'SENIOR']);

const CoverLine = ({ row, mine, onStop, stopping }: { row: ApprovalCoverRow; mine: boolean; onStop: (id: string) => void; stopping: boolean }) => (
  <li className="flex items-center gap-3 rounded-xl border border-border/60 bg-surface p-3">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300" aria-hidden="true">
      <UserCheck size={18} strokeWidth={2.25} />
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="t-card font-display font-bold text-text">{mine ? row.toName : row.fromName}</span>
      <span className="t-meta text-text-muted">
        {mine ? 'Approves for you' : 'You approve for them'} {row.active ? 'until' : 'from'} {row.active ? formatDate(row.endsAt) : `${formatDate(row.startsAt)} to ${formatDate(row.endsAt)}`}
        {row.note ? `. ${row.note}` : ''}
      </span>
    </span>
    <Button variant="outline" size="sm" onClick={() => onStop(row.id)} disabled={stopping} className="shrink-0 pointer-coarse:min-h-11" aria-label={`Stop the cover with ${mine ? row.toName : row.fromName}`}>
      <X size={14} aria-hidden="true" />
      Stop
    </Button>
  </li>
);

const MAX_COVERS_GIVEN = 3;
const MAX_COVER_DAYS = 60;

const OWN_DEPARTMENT = 'Your department';
const ORG_WIDE = 'PC and Admin';
const OTHER_HEADS = 'Other department heads';
const GROUP_ORDER = [OWN_DEPARTMENT, ORG_WIDE, OTHER_HEADS];

const personGroup = (person: CoverPerson, ownDepartmentId: string | null) => {
  if (ownDepartmentId && person.departmentId === ownDepartmentId) return OWN_DEPARTMENT;
  if (person.role === 'ADMIN' || person.role === 'PC') return ORG_WIDE;
  return OTHER_HEADS;
};

const personOptions = (people: CoverPerson[], ownDepartmentId: string | null): ComboboxOption[] =>
  people
    .map((person) => ({
      value: person.id,
      label: person.name,
      hint: [ROLE_LABEL[person.role], person.departmentName].filter(Boolean).join(' · '),
      group: personGroup(person, ownDepartmentId),
    }))
    .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.label.localeCompare(b.label));

const coverState = (rows: ApprovalCoverRow[]): { tone: StatePillTone; label: string } => {
  if (rows.some((row) => row.active)) return { tone: 'live', label: 'On' };
  if (rows.length > 0) return { tone: 'draft', label: 'Scheduled' };
  return { tone: 'off', label: 'Off' };
};

/** `openRequest`: bump it to open the form and bring the card into view (the page's quick-action button does). */
export const ApprovalCoverCard = ({ openRequest = 0 }: { openRequest?: number }) => {
  const { user } = useAuth();
  const allowed = !!user && COVER_ROLES.has(user.role);
  const cover = useApprovalCoverQuery();
  const people = useCoverPeopleQuery();
  const start = useStartApprovalCoverMutation();
  const stop = useStopApprovalCoverMutation();
  const titleId = useId();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [toUserId, setToUserId] = useState('');
  const [range, setRange] = useState<DateRangeValue>({ from: null, to: null });
  const [note, setNote] = useState('');
  const sectionRef = useRef<HTMLElement>(null);

  const [seenRequest, setSeenRequest] = useState(openRequest);
  if (seenRequest !== openRequest) {
    setSeenRequest(openRequest);
    setOpen(true);
  }
  useEffect(() => {
    if (openRequest > 0) sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [openRequest]);

  const ownDepartmentId = user?.departmentId ?? null;
  const options = useMemo(() => personOptions(people.data ?? [], ownDepartmentId), [people.data, ownDepartmentId]);

  if (!allowed) return null;

  const canStart = !!toUserId && !!range.to && !start.isPending;
  const submit = () => {
    if (!canStart || !range.to) return;
    const from = range.from && range.from.getTime() > Date.now() ? range.from : null;
    start.mutate(
      { toUserId, endsAt: endOfDay(range.to).toISOString(), ...(from ? { startsAt: from.toISOString() } : {}), ...(note.trim() ? { note: note.trim() } : {}) },
      { onSuccess: () => { setToUserId(''); setRange({ from: null, to: null }); setNote(''); setOpen(false); } },
    );
  };

  const received = cover.data?.received ?? [];
  const given = cover.data?.given ?? [];
  const state = cover.data ? coverState([...given, ...received]) : null;
  const canAdd = given.length < MAX_COVERS_GIVEN;
  const picked = people.data?.find((p) => p.id === toUserId);
  const warning = picked ? awayWarning(picked.name, clashingAway(picked.away, range.from, range.to), !!range.to) : null;

  return (
    <section ref={sectionRef} aria-labelledby={titleId} className="flex scroll-mt-20 flex-col rounded-2xl border border-border/60 bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-4">
        <header className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300" aria-hidden="true">
            <CalendarClock size={18} strokeWidth={2.25} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="t-card font-display font-bold text-text">Approval cover</h2>
              {state && <StatePill tone={state.tone} label={state.label} />}
            </span>
            <span className="hidden t-meta text-text-muted sm:block">Going on leave? Let someone else approve for you.</span>
          </span>
          {(canAdd || open) && (
            <Button
              variant={open ? 'ghost' : 'outline'}
              size="sm"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={formId}
              className="shrink-0 gap-1.5 font-display transition-all duration-200 ease-out pointer-coarse:min-h-11"
            >
              {open ? <X size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
              {open ? 'Close' : given.length > 0 ? 'Add cover' : 'Set up'}
            </Button>
          )}
        </header>

        {cover.isPending ? (
          <Skeleton className="h-16 rounded-xl" />
        ) : cover.isError ? (
          <InlineError message="We couldn't load your covers." onRetry={() => void cover.refetch()} />
        ) : (
          <>
            {received.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="People you are covering">
                {received.map((row) => (
                  <CoverLine key={row.id} row={row} mine={false} onStop={(id) => stop.mutate(id)} stopping={stop.isPending && stop.variables === row.id} />
                ))}
              </ul>
            )}
            {given.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="People covering for you">
                {given.map((row) => (
                  <CoverLine key={row.id} row={row} mine onStop={(id) => stop.mutate(id)} stopping={stop.isPending && stop.variables === row.id} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <Collapse open={open} id={formId}>
        <div className="flex flex-col gap-4 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <BuilderField label="Who approves for you">
              <Combobox
                value={toUserId}
                onChange={setToUserId}
                options={options}
                isLoading={people.isPending}
                placeholder="Pick a person"
                label="Who approves for you"
                searchPlaceholder="Search name, role or department"
              />
            </BuilderField>
            <BuilderField label="Leave dates">
              <DateRangePicker value={range} onChange={setRange} minDate={new Date()} maxSpanDays={MAX_COVER_DAYS} placeholder="Pick the leave dates" />
            </BuilderField>
          </div>
          <div aria-live="polite" className="contents">
            {warning && <NoticeBanner tone="warning" icon={CalendarOff}>{warning}</NoticeBanner>}
          </div>
          <Input
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={191}
            placeholder="e.g. On leave, back on the 4th"
          />

          <NoticeBanner tone="info" icon={Info}>
            Until the end date they can decide on the checklists, tickets and delegations you can, and they get the same reminders. Nobody can approve work they do themselves. You can stop it any time.
          </NoticeBanner>
          {options.length === 0 && people.isSuccess && (
            <p className="flex items-center gap-1.5 t-meta font-display text-text-muted">
              <UserMinus size={14} aria-hidden="true" />
              No other approver found to cover for you.
            </p>
          )}

          <Button variant="primary" onClick={submit} isLoading={start.isPending} disabled={!canStart} className="w-full gap-1.5 font-display pointer-coarse:min-h-11 sm:w-fit">
            {!start.isPending && <CalendarClock size={16} aria-hidden="true" />}
            Start cover
          </Button>
        </div>
      </Collapse>
    </section>
  );
};
