import { Fragment } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FIRST_COL_WIDTH_CLASS, NUM_CLASS, TABLE_FRAME_CLASS, TD_CLASS, TD_STICKY_CLASS, TH_CLASS, TH_CORNER_CLASS, TR_CLASS } from '../../../components/dataTable';
import { dayHeading } from '../../verification/checklistSections';
import { useOrgToday } from '../useOrgToday';
import { entryKey, type StoreEntry, type StoreGroup } from './groupStores';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const NAME = 'min-w-0 break-words rounded-sm text-left t-card font-display outline-none transition-colors duration-150 group-hover:text-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:group-hover:text-primary-300';
const NAME_CELL = cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS);

export interface BoardColumn<F> {
  label: string;
  /** Null for nothing to show yet. */
  value: (figures: F) => number | null;
  tone: (value: number) => string;
  unit?: '%';
}

/** A date and time shown after the latest date. */
export interface TimeColumn<F> {
  label: string;
  value: (figures: F) => string | null;
}

interface CellsProps<F> {
  store: string;
  latestDay: string;
  today: string;
  figures: F;
  columns: readonly BoardColumn<F>[];
  timeColumn?: TimeColumn<F>;
}

/** The store, the latest date and the figures: the same cells for a checklist and for each store inside it. */
const FigureCells = <F,>({ store, latestDay, today, figures, columns, timeColumn }: CellsProps<F>) => {
  const { label: day, detail } = dayHeading(latestDay.slice(0, 10), today);
  return (
    <>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{store}</td>
      <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{day}, {detail}</td>
      {timeColumn && <td className={cn(TD_CLASS, 'whitespace-nowrap tabular-nums')}>{timeColumn.value(figures) ?? '–'}</td>}
      {columns.map(({ label, value, tone, unit = '' }) => {
        const shown = value(figures);
        return <td key={label} className={cn(TD_CLASS, NUM_CLASS, 'font-display font-semibold', shown === null || (shown === 0 && !unit) ? 'text-text-light' : tone(shown))}>{shown === null ? '–' : `${shown}${unit}`}</td>;
      })}
    </>
  );
};

interface EntryRowProps<E extends StoreEntry> {
  entry: E;
  to: string;
  today: string;
  columns: readonly BoardColumn<E>[];
  timeColumn?: TimeColumn<E>;
  nested?: boolean;
}

const EntryRow = <E extends StoreEntry>({ entry, to, today, columns, timeColumn, nested = false }: EntryRowProps<E>) => {
  const navigate = useNavigate();
  return (
    <tr onClick={(e) => { if (!e.defaultPrevented) void navigate(to, { viewTransition: true }); }} className={cn(TR_CLASS, nested && 'view-enter')}>
      <td className={cn(NAME_CELL, nested && 'pl-9')}>
        <Link viewTransition to={to} data-view-key={to} aria-label={`${entry.name}, ${entry.storeName}`} className={cn(NAME, 'line-clamp-2', nested ? 'font-medium text-text-secondary' : 'font-semibold text-text')}>
          {entry.name}
        </Link>
      </td>
      <FigureCells store={entry.storeName} latestDay={entry.latestDay} today={today} figures={entry} columns={columns} timeColumn={timeColumn} />
    </tr>
  );
};

interface StoreBoardTableProps<F, E extends StoreEntry & F> {
  caption: string;
  /** What a row is: a checklist or an audit. */
  heading: string;
  groups: readonly (StoreGroup<E> & F)[];
  columns: readonly BoardColumn<F>[];
  timeColumn?: TimeColumn<F>;
  pathOf: (entry: E) => string;
}

/** The checklists as rows: name, store, the latest date and the figures. One with several stores keeps a row for each under its total. */
export const StoreBoardTable = <F, E extends StoreEntry & F>({ caption, heading, groups, columns, timeColumn, pathOf }: StoreBoardTableProps<F, E>) => {
  const today = useOrgToday();
  const [closed, setClosed] = useKeptOnBack<ReadonlySet<string>>('closed-groups', () => new Set());
  const toggle = (key: string) => setClosed((prev) => {
    const next = new Set(prev);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  return (
    <div className={TABLE_FRAME_CLASS}>
      <table className="w-full min-w-[48rem] border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>{heading}</th>
            <th scope="col" className={TH_CLASS}>Store</th>
            <th scope="col" className={TH_CLASS}>Latest date</th>
            {timeColumn && <th scope="col" className={TH_CLASS}>{timeColumn.label}</th>}
            {columns.map(({ label }) => <th key={label} scope="col" className={cn(TH_CLASS, 'text-right')}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const { key, name, stores, latestDay } = group;
            if (stores.length === 1) return <EntryRow key={key} entry={stores[0]} to={pathOf(stores[0])} today={today} columns={columns} timeColumn={timeColumn} />;
            const open = !closed.has(key);
            return (
              <Fragment key={key}>
                <tr onClick={() => toggle(key)} className={TR_CLASS}>
                  <td className={NAME_CELL}>
                    <button type="button" aria-expanded={open} className={cn(NAME, 'flex cursor-pointer items-center gap-2 font-semibold text-text')}>
                      <ChevronDown size={16} aria-hidden className={cn('shrink-0 text-text-muted transition-transform duration-200 ease-out motion-reduce:transition-none', !open && '-rotate-90')} />
                      <span className="line-clamp-2">{name}</span>
                    </button>
                  </td>
                  <FigureCells store={`${stores.length} stores`} latestDay={latestDay} today={today} figures={group} columns={columns} timeColumn={timeColumn} />
                </tr>
                {open && stores.map((entry) => <EntryRow key={entryKey(entry)} nested entry={entry} to={pathOf(entry)} today={today} columns={columns} timeColumn={timeColumn} />)}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
