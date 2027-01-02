import { useState, type ReactNode } from 'react';
import { CheckCircle2, CircleOff, ListFilter, Plus } from 'lucide-react';
import {
  ClearFilters,
  CreateButton,
  Fab,
  SearchField,
  Skeleton,
  ViewToggle,
  type CreateMenuItem,
  type EntityStatusFilterValue,
  type FabAction,
  type ViewTab,
} from '../../../components';
import { OptionSection, OptionSegmented, OptionsSheet } from '../../../components/optionsSheet';
import type { DirectoryView } from './useDirectoryView';

interface OrgToolbarProps<V extends string> {
  /** Sits before the search box, such as the page's own tabs. */
  before?: ReactNode;
  /** Sits after the filter button, such as a menu of rarer actions. */
  extra?: ReactNode;
  searchLabel: string;
  searchPlaceholder: string;
  searchText: string;
  onSearchText: (value: string) => void;
  /** Left out when the list has only one look. */
  views?: { tabs: ViewTab<V>[]; value: V; onChange: (view: V) => void; storageKey: string };
  /** Left out on pages where nothing is created. */
  newLabel?: string;
  onNew?: () => void;
  onPreloadForm?: () => void;
  /** More ways to add, offered beside the main button and in the phone's Create sheet. */
  createMenu?: readonly (CreateMenuItem & { hint: string })[];
  /** Clears the phone's floating button away while something else sits at the bottom. */
  hideFab?: boolean;
  activeCount: number;
  subtitle: string;
  showLabel: string;
  canReset: boolean;
  onReset: () => void;
  resultText: string | null;
  onClearFilters: () => void;
  children: ReactNode;
}

const NO_MENU: readonly never[] = [];

export const OrgToolbar = <V extends string = DirectoryView>({
  before, extra, searchLabel, searchPlaceholder, searchText, onSearchText, views, newLabel, onNew, onPreloadForm, createMenu = NO_MENU, hideFab = false,
  activeCount, subtitle, showLabel, canReset, onReset, resultText, onClearFilters, children,
}: OrgToolbarProps<V>) => {
  const [showOptions, setShowOptions] = useState(false);
  const fabActions: FabAction[] = !newLabel || !onNew ? [] : [
    { key: 'new', label: newLabel, icon: Plus, onClick: onNew },
    ...createMenu.map(({ key, label, hint, icon, onSelect }) => ({ key, label, description: hint, icon, onClick: onSelect })),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {before && <div className="contents md:max-xl:flex md:max-xl:basis-full">{before}</div>}
        <SearchField
          value={searchText}
          onChange={onSearchText}
          label={searchLabel}
          placeholder={searchPlaceholder}
          className="basis-40 sm:basis-56 sm:max-w-sm"
        />

        {/* In the row's own free space on a computer, so the list below stays where it was; under it on smaller screens. */}
        {resultText && (
          <div className="flex items-center gap-3 max-lg:order-last max-lg:basis-full">
            <span aria-hidden className="t-meta font-display font-semibold tabular-nums text-text-secondary">{resultText}</span>
            {activeCount > 0 && <ClearFilters onClick={onClearFilters} className="max-sm:ml-auto" />}
          </div>
        )}

        <div className="hidden sm:ml-auto sm:block">
          {views && <ViewToggle iconOnly tabs={views.tabs} value={views.value} onChange={views.onChange} storageKey={views.storageKey} />}
        </div>

        <OptionsSheet
          isOpen={showOptions}
          setIsOpen={setShowOptions}
          activeCount={activeCount}
          subtitle={subtitle}
          onReset={onReset}
          canReset={canReset}
          showLabel={showLabel}
        >
          {children}
        </OptionsSheet>

        {extra}

        {/* Phones add through the floating button, the same as People, so the search row keeps its room. */}
        {newLabel && onNew && <CreateButton label={newLabel} onClick={onNew} onPreload={onPreloadForm} menu={createMenu} className="hidden md:inline-flex" />}
        {newLabel && !hideFab && <Fab aria-label={newLabel} sheetTitle="Create" actions={fabActions} />}
      </div>

      <span className="sr-only" aria-live="polite">{resultText ?? ''}</span>
    </div>
  );
};

export const OrgStatusSection = ({ value, onChange, counts }: {
  value: EntityStatusFilterValue;
  onChange: (value: EntityStatusFilterValue) => void;
  counts: { all: number; active: number; inactive: number };
}) => (
  <OptionSection label="Status">
    <OptionSegmented
      options={[
        { value: 'all', label: `All ${counts.all}`, icon: ListFilter, tone: 'bg-primary-600' },
        { value: 'active', label: `Active ${counts.active}`, icon: CheckCircle2, tone: 'bg-success-strong' },
        { value: 'inactive', label: `Inactive ${counts.inactive}`, icon: CircleOff, tone: 'bg-solid-muted' },
      ]}
      value={value}
      onChange={onChange}
    />
  </OptionSection>
);

export const OrgTableSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <div className="w-full overflow-hidden rounded-lg border border-border/60" role="status" aria-label="Loading">
    <div className="h-10 bg-primary-800" aria-hidden="true" />
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 px-3 py-3 border-b border-border/40 last:border-b-0">
        <Skeleton className="size-8 rounded-lg shrink-0" />
        <Skeleton className="h-3.5 w-40" />
        <div className="flex-1" />
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
    ))}
  </div>
);
