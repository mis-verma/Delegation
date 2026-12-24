import { useState, type ReactNode } from 'react';
import { CreateButton } from '../../../components/createButton';
import { AppliedFilters, Fab, SlidingTabs, type FabAction } from '../../../components';
import {
  ArrowDownAZ, ArrowUpDown, BriefcaseBusiness, Building2, Clock, Crown, LayoutGrid, MapPinOff, ShieldCheck, Store, Table2,
  UserCheck, Activity, Upload, FileSpreadsheet, Layers, MailCheck, List as ListIcon, Plus, Eye, Download, type LucideIcon,
} from 'lucide-react';
import {
  Button,
  Combobox,
  SearchField,
  ViewToggle,
  type ComboboxOption,
  type EntityStatusFilterValue,
  type ViewTab,
} from '../../../components';
import {
  OptionsSheet, OptionSection, OptionSelect, ChoiceChip, ChoiceIcon, ChoiceWrap, ChoiceClear,
} from '../../../components/optionsSheet';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { OrgStatusSection } from '../directory/OrgToolbar';
import { ROLE_META, ROLE_ORDER } from '../roleBadge';
import type { SortDir, UserFilters, UserSortKey, UserView } from './useFilteredUsers';

interface UserToolbarProps {
  searchText: string;
  onSearchText: (value: string) => void;
  filters: UserFilters;
  onFilters: (patch: Partial<UserFilters>) => void;
  counts: { all: number; active: number; inactive: number };
  sort: UserSortKey;
  dir: SortDir;
  onSort: (key: UserSortKey) => void;
  view: UserView;
  onView: (view: UserView) => void;
  hasFilters: boolean;
  onClear: () => void;
  departmentOptions: ComboboxOption[];
  storeOptions: ComboboxOption[];
  occupationOptions: ComboboxOption[];
  shownCount: number;
  totalPeople: number;
  resultText: string | null;
  onNew?: () => void;
  onImport?: () => void;
  exportMenu?: ReactNode;
  onPreloadForm: () => void;
}

const VIEW_TABS: ViewTab<UserView>[] = [
  { key: 'group', label: 'By store', icon: Store },
  { key: 'cards', label: 'Cards', icon: LayoutGrid },
  { key: 'list', label: 'List', icon: ListIcon },
  { key: 'table', label: 'Table', icon: Table2, mobileHidden: true },
];

type PhoneView = Extract<UserView, 'cards' | 'group'>;
const PHONE_VIEW_LABEL: Record<PhoneView, string> = { group: 'By store', cards: 'Everyone' };
const PHONE_VIEW_ICON: Record<PhoneView, LucideIcon> = { group: Store, cards: ListIcon };

const SORT_LABEL: Record<UserSortKey, string> = {
  name: 'Name',
  role: 'Role',
  department: 'Department',
  store: 'Store',
  status: 'Status',
  newest: 'Newest',
  lastActive: 'Last active',
};

const SORT_ICON: Record<UserSortKey, LucideIcon> = {
  name: ArrowDownAZ,
  role: ShieldCheck,
  department: Building2,
  store: Store,
  status: UserCheck,
  newest: Clock,
  lastActive: Activity,
};

type FlagKey = 'heads' | 'noDepartment' | 'noStore' | 'invited';

const QUICK_FILTERS: { key: FlagKey; label: string; icon: LucideIcon; tone: string; clears?: 'department' | 'store' }[] = [
  { key: 'heads', label: 'Department heads', icon: Crown, tone: 'bg-primary-700' },
  { key: 'noDepartment', label: 'No department', icon: MapPinOff, tone: 'bg-primary-600', clears: 'department' },
  { key: 'noStore', label: 'No store', icon: MapPinOff, tone: 'bg-primary-600', clears: 'store' },
  { key: 'invited', label: 'Not signed in yet', icon: MailCheck, tone: 'bg-primary-600' },
];

const STATUS_TABS: { value: EntityStatusFilterValue; label: string; shortLabel?: string; count: keyof UserToolbarProps['counts'] }[] = [
  { value: 'all', label: 'All', count: 'all' },
  { value: 'active', label: 'Active', count: 'active' },
  { value: 'inactive', label: 'Deactivated', shortLabel: 'Inactive', count: 'inactive' },
];

export const UserToolbar = ({
  searchText, onSearchText, filters, onFilters, counts, sort, onSort, view, onView, hasFilters, onClear,
  departmentOptions, storeOptions, occupationOptions, shownCount, totalPeople, resultText, onNew, onImport, onPreloadForm, exportMenu,
}: UserToolbarProps) => {
  const phone = useMediaQuery('(max-width: 639px)');
  // Below 1536px the button shows its icon alone, so search, status and actions still share one row.
  const compact = useMediaQuery('(max-width: 1535px)');
  const [showOptions, setShowOptions] = useState(false);

  const places = [
    { key: 'store', flag: 'noStore', label: 'Store', icon: Store, options: storeOptions },
    { key: 'department', flag: 'noDepartment', label: 'Department', icon: Building2, options: departmentOptions },
    { key: 'occupation', label: 'Occupation', icon: BriefcaseBusiness, options: occupationOptions },
  ] satisfies { key: 'store' | 'department' | 'occupation'; flag?: FlagKey; label: string; icon: LucideIcon; options: ComboboxOption[] }[];

  const filterChips: { key: string; label: string; icon: LucideIcon; clear: () => void }[] = [
    ...(phone && filters.status !== 'all' ? [{ key: 'status', label: filters.status === 'active' ? 'Active' : 'Inactive', icon: UserCheck, clear: () => onFilters({ status: 'all' }) }] : []),
    ...(filters.role ? [{ key: 'role', label: ROLE_META[filters.role].label, icon: ShieldCheck, clear: () => onFilters({ role: '' }) }] : []),
    ...places.filter((p) => filters[p.key]).map((p) => {
      const picked = p.options.find((o) => o.value === filters[p.key]);
      return { key: p.key, label: picked?.pickedLabel ?? picked?.label ?? p.label, icon: p.icon, clear: () => onFilters({ [p.key]: '' }) };
    }),
    ...QUICK_FILTERS.filter((q) => filters[q.key]).map((q) => ({ key: q.key, label: q.label, icon: q.icon, clear: () => onFilters({ [q.key]: false }) })),
  ];

  const resetOptions = () => {
    onClear();
    onSort('name');
  };

  const fabActions: FabAction[] = [
    ...(onNew ? [{ key: 'new', label: 'New user', description: 'Add one person and send their invite', icon: Plus, onClick: onNew }] : []),
    ...(onImport ? [{ key: 'import', label: 'Bulk import', description: 'Add many from an Excel or CSV file', icon: FileSpreadsheet, tone: 'bg-success-strong', onClick: onImport }] : []),
  ];

  return (
    <div className="flex flex-col gap-2">
      {/* Same toolbar as Tickets and Delegation: search and scope on the left, views and actions on the right, in one row where there is room; phones keep search and Filter, with the scope inside Filter. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
        <SearchField
          value={searchText}
          onChange={onSearchText}
          label="Search people by name, email, phone or employee ID"
          placeholder="Search name, email, phone or ID"
          className="sm:basis-44 lg:max-w-xs"
        />

        <SlidingTabs
          label="Show people"
          pressed
          size="sm"
          className="shrink-0 max-sm:hidden"
          options={STATUS_TABS.map(({ count, ...tab }) => ({ ...tab, badge: counts[count] }))}
          value={filters.status}
          onChange={(status) => onFilters({ status })}
        />

        <div className="flex items-center gap-2 shrink-0 ml-auto">
        <div className="hidden sm:block shrink-0">
          <ViewToggle iconOnly tabs={VIEW_TABS} value={view} onChange={onView} storageKey="view:people-by" />
        </div>
        <OptionsSheet
          isOpen={showOptions}
          setIsOpen={setShowOptions}
          activeCount={filterChips.length}
          subtitle={`${shownCount} of ${totalPeople} people`}
          onReset={resetOptions}
          canReset={hasFilters || sort !== 'name'}
          showLabel={`Show ${shownCount} ${shownCount === 1 ? 'person' : 'people'}`}
          triggerLabel="Filter"
          iconOnly={compact}
        >
          {phone && (
            <>
              <OptionSection icon={Eye} label="View">
                <OptionSelect labels={PHONE_VIEW_LABEL} icons={PHONE_VIEW_ICON} value={view === 'group' ? 'group' : 'cards'} onChange={onView} />
              </OptionSection>
              <OrgStatusSection value={filters.status} onChange={(status) => onFilters({ status })} counts={counts} />
            </>
          )}

          <OptionSection icon={ArrowUpDown} label="Sort by">
            <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={sort} onChange={onSort} />
          </OptionSection>

          <OptionSection icon={ShieldCheck} label="Role" aside={!!filters.role && <ChoiceClear onClick={() => onFilters({ role: '' })} />}>
            <ChoiceWrap>
              {ROLE_ORDER.map((r) => (
                <ChoiceChip
                  key={r}
                  active={filters.role === r}
                  onClick={() => onFilters({ role: filters.role === r ? '' : r })}
                  lead={<ChoiceIcon icon={ShieldCheck} tone="bg-primary-700" />}
                >
                  {ROLE_META[r].label}
                </ChoiceChip>
              ))}
            </ChoiceWrap>
          </OptionSection>

          {places.map(({ key, flag, label, icon, options }) => options.length > 0 && (
            <OptionSection key={key} icon={icon} label={label}>
              <Combobox
                id={`user-filter-${key}`}
                label={label}
                value={filters[key] || ''}
                onChange={(v) => onFilters({ [key]: v, ...(flag && { [flag]: false }) })}
                options={options}
                emptyOptionLabel={`Any ${label.toLowerCase()}`}
                placeholder={`Search ${label.toLowerCase()}...`}
              />
            </OptionSection>
          ))}

          <OptionSection icon={Layers} label="Quick filters">
            <ChoiceWrap>
              {QUICK_FILTERS.map(({ key, label, icon, tone, clears }) => (
                <ChoiceChip
                  key={key}
                  active={filters[key]}
                  onClick={() => onFilters({ [key]: !filters[key], ...(clears && { [clears]: '' }) })}
                  lead={<ChoiceIcon icon={icon} tone={tone} />}
                >
                  {label}
                </ChoiceChip>
              ))}
            </ChoiceWrap>
          </OptionSection>
          {phone && exportMenu && (
            <OptionSection icon={Download} label="Export">
              {exportMenu}
            </OptionSection>
          )}
        </OptionsSheet>

        {!phone && exportMenu}

        {onNew ? (
          <CreateButton
            label="New user"
            onClick={onNew}
            onPreload={onPreloadForm}
            className="hidden md:inline-flex"
            menu={onImport ? [{ key: 'import', label: 'Bulk import', hint: 'Add many from an Excel or CSV file', icon: FileSpreadsheet, tone: 'bg-success-strong', onSelect: onImport }] : undefined}
            menuLabel="More ways to add people"
          />
        ) : onImport && (
          <Button variant="outline" size="sm" onClick={onImport} className="hidden md:inline-flex gap-1.5 pointer-coarse:h-11">
            <Upload size={16} aria-hidden="true" />
            Import
          </Button>
        )}
        {fabActions.length > 0 && <Fab sheetTitle="Add people" aria-label="Add people" actions={fabActions} />}
        </div>
      </div>

      <span className="sr-only" aria-live="polite">{resultText ?? ''}</span>
      <AppliedFilters
        items={filterChips.map(({ key, label, clear }) => ({ key, label, onRemove: clear }))}
        onClearAll={onClear}
      />
    </div>
  );
};
