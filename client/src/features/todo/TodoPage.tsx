import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Flag, ArrowUpDown, FileSpreadsheet, Plus } from 'lucide-react';
import { AppliedFilters, Fab, SearchField, SlidingTabs, PageBackButton, ViewToggle, type AppliedFilter } from '../../components';
import { CreateButton } from '../../components/createButton';
import { useAuth } from '@/context/AuthContext';
import { CreatedRangeBanner, CreatedRangePicker } from '../../components/createdRangeBanner';
import { useCreatedRange, useDueRange } from '../../lib/createdRange';
import {
  OptionsSheet, OptionSection, OptionSegmented, ChoiceChip, ChoiceIcon, ChoiceWrap, ChoiceClear,
} from '../../components/optionsSheet';
import { PRIORITY_MAP } from '../tasks/taskDisplay';
import { TodoList } from './TodoList';
import { TodoQuickStats, type TodoQuickFilterKey } from './TodoQuickStats';
import { TODO_SORT_LABEL, TODO_SORT_ICON, sortTodos, type TodoPriorityFilter, type TodoSortKey } from './todoSort';
import { TODO_QUICK_FILTER_PREDICATES, countTodosByFilter } from './todoQuickFilters';
import { DEFAULT_TODO_VIEW, TODO_VIEW_KEYS, TODO_VIEW_TABS, type TodoViewKey } from './todoViews';
import { CreateTodoModal } from './CreateTodoModal';
import { TodoQuickAdd } from './TodoQuickAdd';
import { TodoImportModal } from './TodoImportModal';
import { useTodosQuery } from './hook';
import { readQuickFilterParam } from '../../lib/readQuickFilterParam';
import { readOneOf, useUrlSync } from '../../lib/useUrlSync';
import type { Todo, TodoPriority } from '../../api/todos';

const QUICK_FILTER_VALUES = ['pending', 'completed', 'due', 'delayed'] as const;
const PRIORITIES: TodoPriority[] = ['high', 'medium', 'low'];
const SORT_KEYS = Object.keys(TODO_SORT_LABEL) as TodoSortKey[];
const IMPORT_HINT = 'Add many from an Excel or CSV file';

export const TodoPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showForm, setShowForm] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [quickFilter, setQuickFilter] = useState<TodoQuickFilterKey | null>(
    () => readOneOf(searchParams, 'status', QUICK_FILTER_VALUES) ?? readQuickFilterParam(searchParams, QUICK_FILTER_VALUES),
  );
  const [view, setView] = useState<TodoViewKey>(() => readOneOf(searchParams, 'view', TODO_VIEW_KEYS) ?? DEFAULT_TODO_VIEW);
  const [viewFromUrl] = useState(() => searchParams.has('view'));
  const { user } = useAuth();
  const [priority, setPriority] = useState<TodoPriorityFilter>(() => readOneOf(searchParams, 'priority', PRIORITIES) ?? 'all');
  const [sort, setSort] = useState<TodoSortKey>(() => readOneOf(searchParams, 'sort', SORT_KEYS) ?? 'created');
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  useUrlSync({
    q: search,
    priority: priority === 'all' ? null : priority,
    sort: sort === 'created' ? null : sort,
    status: quickFilter,
    view: view === DEFAULT_TODO_VIEW ? null : view,
    quickFilter: null,
  });
  const { data: allTodos = [], isPending, isError, refetch, dataUpdatedAt } = useTodosQuery();
  const createdRange = useCreatedRange();
  const dueRange = useDueRange();
  const rangeFilter = useMemo(
    () => (t: Todo) => (createdRange.range ? createdRange.matches(t.createdAt) : true) && (dueRange.range ? !!t.dueDate && dueRange.matches(t.dueDate) : true),
    [createdRange, dueRange],
  );
  const todos = useMemo(() => allTodos.filter(rangeFilter), [allTodos, rangeFilter]);

  const createFromUrl = !!searchParams.get('create');
  const closeForm = () => {
    setShowForm(false);
    if (!createFromUrl) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('create');
      return next;
    }, { replace: true });
  };

  const toggleQuickFilter = (key: TodoQuickFilterKey) => setQuickFilter((prev) => (prev === key ? null : key));
  const quickCounts = useMemo(() => countTodosByFilter(todos), [todos]);

  const needle = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const byStatus = quickFilter ? todos.filter(TODO_QUICK_FILTER_PREDICATES[quickFilter]) : todos;
    const byPriority = priority === 'all' ? byStatus : byStatus.filter((t) => t.priority === priority);
    const searched = needle ? byPriority.filter((t) => t.text.toLowerCase().includes(needle)) : byPriority;
    return sortTodos(searched, sort);
  }, [todos, quickFilter, priority, needle, sort]);
  const shownCount = visible.length;

  const clearFilters = () => {
    setPriority('all');
    setQuickFilter(null);
    setSearch('');
  };

  const applied: AppliedFilter[] = [
    ...(dueRange.range ? [{ key: 'due', label: `Due ${dueRange.range.label}`, onRemove: dueRange.clear }] : []),
    ...(priority === 'all' ? [] : [{ key: 'priority', label: `${PRIORITY_MAP[priority].label} priority`, onRemove: () => setPriority('all') }]),
  ];

  const openForm = () => setShowForm(true);
  const openImport = () => setShowImport(true);

  return (
    <div className="flex flex-col gap-3 sm:gap-4 pt-2.5 mx-auto w-full max-w-(--container-width)">
      <h1 className="sr-only">To-Do</h1>
      <PageBackButton />
      <CreatedRangeBanner range={createdRange.range} onClear={createdRange.clear} noun="to-dos" />

      <Fab
        sheetTitle="Add to-dos"
        actions={[
          { key: 'add', label: 'New to-do', icon: Plus, onClick: openForm },
          { key: 'import', label: 'Bulk import', icon: FileSpreadsheet, tone: 'bg-success-strong', description: IMPORT_HINT, onClick: openImport },
        ]}
      />

      <TodoQuickStats
        counts={quickCounts}
        active={quickFilter}
        onToggle={toggleQuickFilter}
        isLoading={isPending}
        error={isError && dataUpdatedAt === 0}
        onRetry={() => void refetch()}
      />

      <div className="max-sm:hidden">
        <TodoQuickAdd />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <SearchField
            value={search}
            onChange={setSearch}
            label="Search your to-dos"
            placeholder="Search to-dos"
            className="sm:basis-44 lg:max-w-xs"
          />
          <SlidingTabs
            label="Show to-dos"
            pressed
            size="sm"
            className="shrink-0 max-sm:hidden"
            options={[
              { value: 'all', label: 'All', badge: todos.length },
              { value: 'pending', label: 'Pending', badge: quickCounts.pending },
              { value: 'completed', label: 'Done', badge: quickCounts.completed },
            ]}
            value={quickFilter ?? 'all'}
            onChange={(next) => setQuickFilter(next === 'all' ? null : next)}
          />

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="shrink-0 max-sm:hidden">
              <ViewToggle iconOnly tabs={TODO_VIEW_TABS} value={view} onChange={setView} storageKey={viewFromUrl ? undefined : `view:todos:${user?.id ?? 'anon'}`} />
            </div>
            <CreatedRangePicker createdRange={dueRange} label="Due date" className="hidden sm:inline-flex shrink-0" />
            <OptionsSheet
              isOpen={showOptions}
              setIsOpen={setShowOptions}
              activeCount={priority === 'all' ? 0 : 1}
              subtitle={`${shownCount} of ${todos.length} to-dos`}
              onReset={() => { setPriority('all'); setSort('created'); }}
              canReset={priority !== 'all' || sort !== 'created'}
              showLabel={`Show ${shownCount} ${shownCount === 1 ? 'to-do' : 'to-dos'}`}
              triggerLabel="Filter"
              iconOnly
            >
              <OptionSection icon={Flag} label="Priority" aside={priority !== 'all' && <ChoiceClear onClick={() => setPriority('all')} />}>
                <ChoiceWrap>
                  {PRIORITIES.map((p) => (
                    <ChoiceChip
                      key={p}
                      active={priority === p}
                      onClick={() => setPriority(priority === p ? 'all' : p)}
                      lead={<ChoiceIcon icon={PRIORITY_MAP[p].icon} tone={PRIORITY_MAP[p].solid} />}
                    >
                      {PRIORITY_MAP[p].label}
                    </ChoiceChip>
                  ))}
                </ChoiceWrap>
              </OptionSection>

              <OptionSection icon={ArrowUpDown} label="Sort by">
                <OptionSegmented
                  options={SORT_KEYS.map((k) => ({ value: k, label: TODO_SORT_LABEL[k], icon: TODO_SORT_ICON[k] }))}
                  value={sort}
                  onChange={setSort}
                />
              </OptionSection>
            </OptionsSheet>
            <CreateButton
              label="New to-do"
              onClick={openForm}
              className="hidden md:inline-flex"
              menu={[{ key: 'import', label: 'Bulk import', hint: IMPORT_HINT, icon: FileSpreadsheet, tone: 'bg-success-strong', onSelect: openImport }]}
              menuLabel="More ways to add to-dos"
            />
          </div>
        </div>
        <AppliedFilters items={applied} />
      </div>

      <TodoList
        todos={visible}
        view={view}
        sort={sort}
        quickFilter={quickFilter}
        filtered={quickFilter !== null || priority !== 'all' || needle !== ''}
        isPending={isPending}
        isError={isError}
        onRetry={() => void refetch()}
        onClearFilters={clearFilters}
      />

      <CreateTodoModal open={showForm || createFromUrl} onClose={closeForm} />
      {showImport && <TodoImportModal onClose={() => setShowImport(false)} />}
    </div>
  );
};
