import { lazy, Suspense, useMemo, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Fab, FormChunkFallback, NoticeBanner } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { useTasksQuery } from '../tasks/hook';
import { useTicketsBoardQuery } from '../tickets/hook';
import { useMyChecklistDueDatesQuery, useMyChecklistInstancesQuery } from '../checklist/hook';
import { useEventsQuery } from '../events/hook';
import { useTodosQuery } from '../todo/hook';
import { instanceDeadline } from '../checklist/checklistDisplay';
import { isDatedRecurrence } from '../checklist/recurrenceRegistry';
import { CalendarFilters } from './CalendarFilters';
import { CalendarStats } from './CalendarStats';
import { CalendarGrid } from './CalendarGrid';
import { CalendarAgenda } from './CalendarAgenda';
import { CalendarMonthPicker } from './CalendarMonthPicker';
import { CALENDAR_CREATE_OPTIONS, CALENDAR_ITEM_ICON, buildMonthGrid, calendarFilterKey, dateFromDayKey, dayKey, defaultDueFor, localDayKey, type CalendarCreateKind, type CalendarFilterKey, type CalendarItem } from './calendarDisplay';

const TaskForm = lazy(() => import('../tasks/TaskForm').then((m) => ({ default: m.TaskForm })));
const TicketForm = lazy(() => import('../tickets/TicketForm').then((m) => ({ default: m.TicketForm })));
const TodoFormModal = lazy(() => import('../todo/TodoFormModal').then((m) => ({ default: m.TodoFormModal })));

const NAV_BUTTON =
  'flex size-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-lg text-text-muted transition-colors duration-150 ease-out hover:bg-surface-hover hover:text-text active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 pointer-fine:size-9';

export const CalendarPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isOrgWideRole = user?.role === 'ADMIN' || user?.role === 'PC';

  const [cursor, setCursor] = useState(() => new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const [now] = useState(() => Date.now());
  const today = useMemo(() => new Date(now), [now]);

  const { data: allTasks, isPending: tasksPending, isError: tasksFailed } = useTasksQuery();
  const { data: allTickets, isPending: ticketsPending, isError: ticketsFailed } = useTicketsBoardQuery();
  const { data: instances = [], isPending: instancesPending } = useMyChecklistInstancesQuery({}, { limit: 200 });
  const { data: events, isPending: eventsPending } = useEventsQuery();
  const { data: todos, isPending: todosPending, isError: todosFailed } = useTodosQuery();
  const grid = useMemo(() => buildMonthGrid(year, month), [year, month]);
  const { data: dueDates = [] } = useMyChecklistDueDatesQuery(localDayKey(grid[0]), localDayKey(grid[grid.length - 1]));

  const isPending = tasksPending || ticketsPending || instancesPending || eventsPending || todosPending;
  const isError = tasksFailed || ticketsFailed || todosFailed;

  const runKeys = useMemo(() => new Set(instances.map((inst) => `${inst.definitionId}:${inst.periodKey}`)), [instances]);

  const allItems = useMemo<CalendarItem[]>(() => {
    const mine = (...ids: (string | null | undefined)[]) => isOrgWideRole || ids.includes(user?.id);
    const due = (at: string | number, completed: boolean) => {
      const date = new Date(at);
      return { date, completed, overdue: !completed && date.getTime() < now };
    };
    return [
      ...(allTasks ?? []).flatMap((t) => t.dueDate && mine(t.userId, t.assigneeId, ...(t.additionalAssigneeIds ?? []))
        ? [{ id: `task-${t.id}`, title: t.title, type: 'delegation' as const, link: '/tasks', ...due(t.dueDate, t.status === 'done') }]
        : []),
      ...(allTickets ?? []).flatMap((tk) => tk.tatDueAt && mine(tk.userId, tk.assigneeId)
        ? [{ id: `ticket-${tk.id}`, title: tk.title, type: 'ticket' as const, link: '/tickets', ...due(tk.tatDueAt, tk.status === 'CLOSED') }]
        : []),
      ...instances.map((inst) => ({
        id: `checklist-${inst.id}`, title: inst.title, type: 'checklist' as const, link: `/checklists/${inst.id}`,
        ...due(instanceDeadline(inst), inst.verificationStatus === 'APPROVED'),
        ...(isDatedRecurrence(inst.recurrence) ? { date: dateFromDayKey(inst.periodStart.slice(0, 10)), allDay: true } : {}),
      })),
      ...dueDates.filter((d) => !runKeys.has(`${d.definitionId}:${d.dueOn}`)).map((d) => ({
        id: `due-${d.definitionId}-${d.dueOn}`, title: d.name, type: 'checklist' as const, link: '/checklists',
        date: dateFromDayKey(d.dueOn), completed: false, overdue: false, allDay: true,
      })),
      // The to-do list only ever holds the signed-in person's own, for admins too.
      ...(todos ?? []).flatMap((t) => t.dueDate
        ? [{ id: `todo-${t.id}`, title: t.text, type: 'todo' as const, link: '/todo', ...due(t.dueDate, t.completed) }]
        : []),
      ...(events ?? []).map((e) => ({ id: `event-${e.id}`, title: e.title, type: e.type, link: '/events', date: new Date(e.eventDate), completed: false, overdue: false })),
    ];
  }, [allTasks, allTickets, instances, dueDates, runKeys, events, todos, isOrgWideRole, user?.id, now]);

  const [hidden, setHidden] = useState<ReadonlySet<CalendarFilterKey>>(() => new Set());
  const toggleKind = (key: CalendarFilterKey) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const items = useMemo(() => (hidden.size ? allItems.filter((i) => !hidden.has(calendarFilterKey(i.type))) : allItems), [allItems, hidden]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) {
      const key = dayKey(item.date);
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return map;
  }, [items]);

  const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const shortMonthLabel = cursor.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

  const stats = useMemo(() => {
    const inMonth = items.filter((i) => i.date.getFullYear() === year && i.date.getMonth() === month);
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    return {
      inMonth: inMonth.length,
      overdueInMonth: inMonth.filter((i) => i.overdue).length,
      dueToday: itemsByDay.get(dayKey(today))?.length ?? 0,
      dueThisWeek: items.filter((i) => i.date >= weekStart && i.date < weekEnd).length,
    };
  }, [items, itemsByDay, year, month, today]);

  const [selectedDay, setSelectedDay] = useState(() => new Date());
  const selectedItems = useMemo(
    () => [...(itemsByDay.get(dayKey(selectedDay)) ?? [])].sort((a, b) => a.date.getTime() - b.date.getTime()),
    [selectedDay, itemsByDay],
  );

  const selectDay = (date: Date) => {
    setSelectedDay(date);
    if (date.getFullYear() !== year || date.getMonth() !== month) setCursor(new Date(date.getFullYear(), date.getMonth(), 1));
  };

  const showMonth = (target: Date) => {
    setCursor(target);
    const real = new Date();
    const isThisMonth = target.getFullYear() === real.getFullYear() && target.getMonth() === real.getMonth();
    setSelectedDay(isThisMonth ? real : new Date(target.getFullYear(), target.getMonth(), 1));
  };
  const goToMonth = (delta: number) => showMonth(new Date(year, month + delta, 1));
  const goToToday = () => showMonth(new Date());

  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onSwipeStart = (e: TouchEvent) => { const t = e.touches[0]; swipe.current = t ? { x: t.clientX, y: t.clientY } : null; };
  const onSwipeEnd = (e: TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goToMonth(dx < 0 ? 1 : -1);
  };

  const [creating, setCreating] = useState<{ kind: CalendarCreateKind; due: Date | undefined } | null>(null);
  const startCreate = (kind: CalendarCreateKind, day: Date) => {
    selectDay(day);
    setCreating({ kind, due: defaultDueFor(day, Date.now()) });
  };
  const closeForm = () => setCreating(null);

  return (
    <div className="flex w-full min-w-0 flex-col gap-3 pt-2.5 sm:gap-4 md:pb-16">
      <h1 className="sr-only">Calendar</h1>
      <header className="flex flex-col gap-3 lg:flex-row-reverse lg:items-center lg:justify-between lg:gap-4">
        <nav aria-label="Month" className="flex min-w-0 items-stretch gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-0.5 rounded-xl border border-border/60 bg-surface p-0.5 sm:flex-none">
            <button type="button" onClick={() => goToMonth(-1)} aria-label="Previous month" className={NAV_BUTTON}>
              <ChevronLeft size={18} strokeWidth={2.5} />
            </button>
            <CalendarMonthPicker label={monthLabel} shortLabel={shortMonthLabel} year={year} month={month} onPick={(y, m) => showMonth(new Date(y, m, 1))} />
            <button type="button" onClick={() => goToMonth(1)} aria-label="Next month" className={NAV_BUTTON}>
              <ChevronRight size={18} strokeWidth={2.5} />
            </button>
          </div>
          <button
            type="button"
            onClick={goToToday}
            className="min-h-11 shrink-0 self-stretch cursor-pointer touch-manipulation rounded-xl border border-primary-500/25 bg-primary-500/10 px-3 sm:px-4 t-meta font-display font-semibold text-primary-700 transition-[background-color,border-color,transform] duration-150 ease-out hover:border-primary-500/40 hover:bg-primary-500/15 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 dark:text-primary-300"
          >
            Today
          </button>
        </nav>
        <CalendarFilters hidden={hidden} onToggle={toggleKind} />
      </header>

      {isError && (
        <NoticeBanner tone="danger" icon={AlertTriangle}>
          Some delegations, tickets or to-dos didn&rsquo;t load, so the dates below may be incomplete.
        </NoticeBanner>
      )}

      <CalendarStats
        stats={stats}
        isPending={isPending}
        monthLabel={monthLabel}
        todayWeekday={today.toLocaleDateString(undefined, { weekday: 'long' })}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="min-w-0 touch-pan-y" onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
          <CalendarGrid
            days={grid}
            month={month}
            today={today}
            selectedDay={selectedDay}
            itemsByDay={itemsByDay}
            onSelect={selectDay}
            onCreate={startCreate}
          />
        </div>

        <CalendarAgenda
          day={selectedDay}
          today={today}
          items={selectedItems}
          isPending={isPending}
          onOpenItem={(link) => navigate(link, { viewTransition: true })}
          onCreate={(kind) => startCreate(kind, selectedDay)}
        />
      </div>

      <Fab
        allScreens
        icon={Plus}
        aria-label="Add to the calendar"
        sheetTitle={`Add for ${selectedDay.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`}
        actions={CALENDAR_CREATE_OPTIONS.map(({ kind, title, hint }) => ({
          key: kind,
          label: title,
          description: hint,
          icon: CALENDAR_ITEM_ICON[kind],
          onClick: () => startCreate(kind, selectedDay),
        }))}
      />

      <Suspense fallback={<FormChunkFallback />}>
        {creating?.kind === 'delegation' && <TaskForm onClose={closeForm} defaultDueDate={creating.due} />}
        {creating?.kind === 'ticket' && <TicketForm onClose={closeForm} defaultDueDate={creating.due} />}
        {creating?.kind === 'todo' && <TodoFormModal onClose={closeForm} defaultDueDate={creating.due} />}
      </Suspense>
    </div>
  );
};
