import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, ArrowRightLeft, Ban, CalendarClock, Check, ChevronDown, Flag, Hand, Pencil, Plus, RotateCcw, ShieldCheck, Undo2, UserRound, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ApiError } from '../../api/http';
import type { Role } from '../../api/auth';
import { IconChip } from '../iconChip';
import { TICKET_STATUS_LABEL } from '../../lib/ticketStatusLabel';
import type { TicketStatus } from '../../api/ticket';
import { ROLE_LABEL } from '../../features/admin/roleBadge';
import { Segmented } from '../segmented';
import { PriorityChip } from '../priorityChip';
import { StatusChip, getStatusChipMeta, type StatusChipStatus } from '../statusChip';
import { PRIORITY_CONFIG } from '../../features/tickets/ticketDisplay';
import { type ActivityEntity, type ActivityEvent, type ActivityKind, type ActivitySummary } from '../../api/activity';
import { Skeleton } from '../skeleton';
import { activityQueryOptions } from './activityQuery';
import { ChangeCompare } from './ChangeCompare';
import { ENTRY_CLASS, NODE_CLASS, TONE, type ActivityTone } from './activityTones';

const PAGE = 8;

const KIND: Record<ActivityKind, { icon: LucideIcon; tone: ActivityTone }> = {
  created: { icon: Plus, tone: 'primary' },
  status: { icon: ArrowRightLeft, tone: 'info' },
  approved: { icon: Check, tone: 'success' },
  sent_back: { icon: Undo2, tone: 'danger' },
  due_changed: { icon: CalendarClock, tone: 'coral' },
  priority_changed: { icon: Flag, tone: 'coral' },
  reassigned: { icon: UserRound, tone: 'primary' },
  edited: { icon: Pencil, tone: 'muted' },
  progress: { icon: Activity, tone: 'info' },
  head_approved: { icon: ShieldCheck, tone: 'success' },
  claimed: { icon: Hand, tone: 'primary' },
  head_claimed: { icon: Hand, tone: 'primary' },
  declined: { icon: Ban, tone: 'danger' },
  reopened: { icon: RotateCcw, tone: 'info' },
};

type Filter = 'all' | 'status' | 'updates' | 'changes';

const FILTER_OF: Record<ActivityKind, Exclude<Filter, 'all'>> = {
  created: 'status', status: 'status', approved: 'status', sent_back: 'status', head_approved: 'status', declined: 'status', reopened: 'status',
  progress: 'updates',
  due_changed: 'changes', priority_changed: 'changes', reassigned: 'changes', edited: 'changes', claimed: 'changes', head_claimed: 'changes',
};

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'status', label: 'Status' },
  { value: 'updates', label: 'Updates' },
  { value: 'changes', label: 'Changes' },
];

const DAY = 86_400_000;

const STATUS_ALIAS: Record<string, StatusChipStatus> = { done: 'completed', todo: 'open' };

const chipKey = (label: string | null | undefined): StatusChipStatus | null => {
  if (!label) return null;
  const key = label.trim().toLowerCase().replace(/\s+/g, '_');
  const alias = STATUS_ALIAS[key];
  if (alias) return alias;
  return getStatusChipMeta(key as StatusChipStatus) ? (key as StatusChipStatus) : null;
};

const Remark = ({ text }: { text: string }) => (
  <p className="rounded-lg bg-surface-hover/60 px-3 py-2 text-sm leading-relaxed text-text-secondary whitespace-pre-wrap break-words">{text}</p>
);

/** The same words and calm colour the ticket cards use, so "In progress" never reads as an error here. */
const LogStatus = ({ status, className }: { status: StatusChipStatus; className?: string }) => {
  const { icon, label } = getStatusChipMeta(status);
  const text = TICKET_STATUS_LABEL[status.toUpperCase() as TicketStatus] ?? label;
  return status === 'in_progress'
    ? <IconChip icon={icon} tone="bg-info" label={text} className={className} />
    : <StatusChip status={status} label={text} className={className} />;
};

const StatusStep = ({ from, to }: { from?: string | null; to: string }) => {
  const toKey = chipKey(to);
  if (!toKey) return null;
  const fromKey = chipKey(from);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {fromKey && (
        <>
          <LogStatus status={fromKey} className="opacity-70" />
          <ArrowRight size={16} className="shrink-0 text-text-light" strokeWidth={2.5} aria-label="to" />
        </>
      )}
      <LogStatus status={toKey} />
    </div>
  );
};

const dayLabel = (date: Date) => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const full = date
    .toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) })
    .replace(/,/g, '');
  if (date.toDateString() === today.toDateString()) return { lead: 'Today', full };
  if (date.toDateString() === yesterday.toDateString()) return { lead: 'Yesterday', full };
  return { lead: null, full };
};

const timeLabel = (date: Date) => date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '') : 'No date';

const sentence = (e: ActivityEvent, thing: string) => {
  switch (e.kind) {
    case 'created': return `created this ${thing}`;
    case 'status': return e.to && chipKey(e.to) ? 'changed the status' : `moved it to ${e.to}`;
    case 'approved': return `approved this ${thing}`;
    case 'sent_back': return `sent this ${thing} back`;
    case 'due_changed': return e.to ? (e.from ? 'changed the due date' : 'set a due date') : 'removed the due date';
    case 'priority_changed': return 'changed the priority';
    case 'reassigned': return e.to ? (e.from ? 'gave it to someone else' : 'assigned it') : 'removed the assignee';
    case 'edited': return `edited the ${(e.fields ?? []).join(' and ')}`;
    case 'progress': return 'posted an update';
    case 'head_approved': return `approved this ${thing} for the team`;
    case 'claimed': return `claimed this ${thing}`;
    case 'head_claimed': return `picked up this ${thing} as department head`;
    case 'declined': return `declined this ${thing}`;
    case 'reopened': return `reopened this ${thing}`;
  }
};

const groupByDay = (events: ActivityEvent[]) => {
  const groups: { key: string; date: Date; events: ActivityEvent[] }[] = [];
  for (const e of events) {
    const date = new Date(e.at);
    const key = date.toDateString();
    const last = groups[groups.length - 1];
    if (last?.key === key) last.events.push(e);
    else groups.push({ key, date, events: [e] });
  }
  return groups;
};

const Detail = ({ e, entityType }: { e: ActivityEvent; entityType: ActivityEntity }) => {
  const remark = e.remark ? <Remark text={e.remark} /> : null;
  if ((e.kind === 'status' || e.kind === 'sent_back') && e.to && chipKey(e.to)) {
    return (
      <div className="flex flex-col gap-2">
        <StatusStep from={e.from} to={e.to} />
        {remark}
      </div>
    );
  }
  if (e.kind === 'approved' && e.to && chipKey(e.to)) return <StatusStep from={e.from} to={e.to} />;
  if (e.kind === 'priority_changed' && e.to && entityType === 'Ticket') {
    const meta = PRIORITY_CONFIG[e.to.toUpperCase() as keyof typeof PRIORITY_CONFIG];
    if (meta) {
      const prev = e.from ? PRIORITY_CONFIG[e.from.toUpperCase() as keyof typeof PRIORITY_CONFIG] : undefined;
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          {prev && (<><PriorityChip meta={prev} className="opacity-70" /><ArrowRight size={16} className="shrink-0 text-text-light" strokeWidth={2.5} aria-label="to" /></>)}
          <PriorityChip meta={meta} />
        </div>
      );
    }
  }
  if (e.kind === 'due_changed' && e.to) {
    const delta = e.from ? Math.round((new Date(e.to).getTime() - new Date(e.from).getTime()) / DAY) : 0;
    const tone = delta < 0 ? 'success' : 'primary';
    return (
      <ChangeCompare
        icon={CalendarClock}
        tone={tone}
        from={e.from ? shortDate(e.from) : undefined}
        to={shortDate(e.to)}
        note={delta !== 0 ? `${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'day' : 'days'} ${delta > 0 ? 'later' : 'earlier'}` : undefined}
        noteTone={tone}
      />
    );
  }
  if (e.kind === 'priority_changed' && e.to) return <ChangeCompare icon={Flag} tone="coral" from={e.from ?? undefined} to={e.to} />;
  if (e.kind === 'reassigned' && e.to) return <ChangeCompare icon={UserRound} tone="primary" from={e.from ?? undefined} to={e.to} />;
  return remark;
};

const Row = ({ e, thing, entityType }: { e: ActivityEvent; thing: string; entityType: ActivityEntity }) => {
  const { icon: Icon, tone } = KIND[e.kind];
  const date = new Date(e.at);
  return (
    <li className="relative">
      <span className={cn(NODE_CLASS, TONE[tone])} aria-hidden>
        <Icon size={14} strokeWidth={2.5} />
      </span>

      <article className={ENTRY_CLASS}>
        <header className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm font-display leading-snug text-text-secondary break-words">
            <span className="font-semibold text-text">{e.actor?.name ?? 'System'}</span>{' '}
            {sentence(e, thing)}
            {e.actor?.role && <span className="block t-meta text-text-muted">{ROLE_LABEL[e.actor.role as Role] ?? e.actor.role}</span>}
          </p>
          <time dateTime={e.at} title={date.toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'medium' })} className="shrink-0 pt-0.5 t-meta font-display font-medium tabular-nums text-text-muted">
            {timeLabel(date)}
          </time>
        </header>
        <Detail e={e} entityType={entityType} />
      </article>
    </li>
  );
};

const daysSince = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
  return days < 1 ? 'Since today' : days === 1 ? 'Since yesterday' : `For ${days} days`;
};

const Summary = ({ summary }: { summary: ActivitySummary }) => {
  const statusKey = chipKey(summary.status);
  const facts = [
    { label: 'Status', value: statusKey ? <LogStatus status={statusKey} className="w-fit" /> : summary.status, note: daysSince(summary.statusSince) },
    { label: 'With', value: summary.assignee ?? 'Nobody yet' },
    { label: 'Due', value: summary.dueAt ? shortDate(summary.dueAt) : 'Not set' },
    { label: 'Sent', value: shortDate(summary.createdAt), note: summary.createdBy ? `by ${summary.createdBy}` : undefined },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-border/60 bg-surface-hover/40 p-3.5 sm:grid-cols-4">
      {facts.map(({ label, value, note }) => (
        <div key={label} className="flex min-w-0 flex-col gap-1">
          <dt className="t-meta font-display font-medium text-text-muted">{label}</dt>
          <dd className="flex min-w-0 flex-col gap-0.5 text-sm font-display font-semibold text-text break-words">
            {value}
            {note && <span className="t-meta font-medium text-text-muted">{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
};

export const ActivityFeed = ({ entityType, entityId }: { entityType: ActivityEntity; entityId: string }) => {
  const [shown, setShown] = useState(PAGE);
  const [filter, setFilter] = useState<Filter>('all');
  const { data, isPending, error, isError } = useQuery({
    ...activityQueryOptions(entityType, entityId),
    retry: (count, err) => !(err instanceof ApiError && (err.status === 403 || err.status === 404)) && count < 2,
  });
  const matching = useMemo(() => (data?.events ?? []).filter((e) => filter === 'all' || FILTER_OF[e.kind] === filter), [data, filter]);
  const visible = useMemo(() => matching.slice(0, shown), [matching, shown]);
  const groups = useMemo(() => groupByDay(visible), [visible]);

  if (isError && error instanceof ApiError && (error.status === 403 || error.status === 404)) return null;
  const thing = entityType === 'Task' ? 'delegation' : 'ticket';

  return (
    <section className="flex flex-col gap-4" aria-label="Activity">
      {data && <Summary summary={data.summary} />}
      {data && data.events.length > 1 && (
        <Segmented className="self-start" label="Show" options={FILTERS} value={filter} onChange={(next) => { setFilter(next); setShown(PAGE); }} />
      )}

      {isPending && (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading activity">
          <Skeleton className="h-16 w-full rounded-lg" />
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-3 w-48" />
            </div>
          ))}
        </div>
      )}

      {isError && !isPending && <p className="t-meta font-medium text-danger">Could not load the activity. Refresh to try again.</p>}

      {data && (
        <>
          {matching.length === 0 && <p className="py-4 text-center text-sm text-text-muted">Nothing here yet.</p>}
          {groups.map((group) => {
            const label = dayLabel(group.date);
            return (
              <div key={group.key} className="flex flex-col gap-2" role="group" aria-label={label.full}>
                <div className="sticky top-0 z-10 -mx-1 flex items-center gap-2 bg-surface px-1 py-1">
                  <span className="inline-flex items-center gap-1.5 t-meta font-display font-semibold text-text-secondary">
                    {label.lead && <span className="font-bold text-text">{label.lead}</span>}
                    {label.lead && <span className="text-text-light" aria-hidden>·</span>}
                    <span>{label.full}</span>
                  </span>
                  <span className="h-px flex-1 bg-border/70" aria-hidden />
                </div>
                <ol className="relative flex flex-col gap-2 pl-11 before:absolute before:bottom-5 before:left-[15px] before:top-5 before:w-0.5 before:rounded-full before:bg-primary-500/40">
                  {group.events.map((e) => <Row key={e.id} e={e} thing={thing} entityType={entityType} />)}
                </ol>
              </div>
            );
          })}

          {matching.length > shown && (
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 self-start rounded-full border border-border px-3 t-meta font-display font-semibold text-text-secondary outline-none transition-colors hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11"
            >
              <ChevronDown size={16} strokeWidth={2.5} />
              Show earlier ({matching.length - shown})
            </button>
          )}
          {data.truncated && <p className="t-meta font-medium text-text-muted">Older history is not shown.</p>}
        </>
      )}
    </section>
  );
};
