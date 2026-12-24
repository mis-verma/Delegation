import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowDownAZ, ArrowUpDown, CalendarClock, ClipboardList, SearchX, UserMinus, type LucideIcon } from 'lucide-react';
import { COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, LoadIn, PageHeader, PageNav } from '../../../components';
import { OptionSection, OptionSelect } from '../../../components/optionsSheet';
import { useGoBack } from '../../../lib/historyBack';
import { OrgToolbar } from '../../admin/directory/OrgToolbar';
import { useOrgList } from '../../admin/directory/useOrgList';
import { useFormerPeopleQuery } from '../hook';
import { FormerPersonCard } from './FormerPersonCard';
import { FormerPersonHistory } from './FormerPersonHistory';
import { toRow, type FormerPersonRow } from './formerPeople';

type SortKey = 'recent' | 'name' | 'runs';
const SORT_LABEL: Record<SortKey, string> = { recent: 'Left most recently', name: 'Name A-Z', runs: 'Checklists, most first' };
const SORT_ICON: Record<SortKey, LucideIcon> = { recent: CalendarClock, name: ArrowDownAZ, runs: ClipboardList };
const SORTERS: Record<SortKey, ((a: FormerPersonRow, b: FormerPersonRow) => number) | null> = {
  recent: (a, b) => Date.parse(b.leftAt) - Date.parse(a.leftAt),
  name: null,
  runs: (a, b) => b.runsAssigned - a.runsAssigned,
};

const NOUN = ['person', 'people'] as const;
const PERSON_PARAM = 'person';
const matches = (p: FormerPersonRow, needle: string) => [p.name, p.departmentName, p.storeName].some((text) => text?.toLowerCase().includes(needle));

export const FormerPeoplePage = () => {
  const { data, isPending, isError, refetch } = useFormerPeopleQuery();
  const [params, setParams] = useSearchParams();
  const people = useMemo(() => (data ?? []).map(toRow), [data]);
  const list = useOrgList({ items: people, matches, sorters: SORTERS, noun: NOUN });

  // The open person lives in the address, so the phone's own back button returns to the list.
  const openId = params.get(PERSON_PARAM);
  const person = people.find((p) => p.id === openId);
  const open = useCallback((id: string) => {
    setParams((prev) => { prev.set(PERSON_PARAM, id); return prev; });
    window.scrollTo({ top: 0 });
  }, [setParams]);
  const goBack = useGoBack('/admin/checklist-former', { replace: true });

  const renderContent = () => {
    if (isPending) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: 9 }, (_, i) => <CompactCardSkeleton key={i} score={false} />)}
      </div>
    );
    if (isError) return <InlineError message="We couldn't load the list. Check your connection and try again." onRetry={() => refetch()} />;
    if (people.length === 0) return <EmptyState icon={UserMinus} title="Nobody has left yet" description="People you deactivate show up here with their checklist history." />;
    if (list.filtered.length === 0) return (
      <EmptyState icon={SearchX} title="Nobody matches" description="Try a different name, department or store." action={{ label: 'Clear search', onClick: list.toolbar.onClearFilters }} />
    );
    return (
      <LoadIn className={COMPACT_GRID}>
        {list.pageItems.map((p) => <FormerPersonCard key={p.id} person={p} onOpen={open} />)}
      </LoadIn>
    );
  };

  return (
    <div className="flex w-full flex-col gap-3 pt-2.5">
      <PageHeader icon={UserMinus} title="Former People" />
      {person ? (
        <FormerPersonHistory key={person.id} person={person} onBack={goBack} />
      ) : (
        <>
          <OrgToolbar searchLabel="Search former people" searchPlaceholder="Search name or team" {...list.toolbar}>
            <OptionSection icon={ArrowUpDown} label="Sort by">
              <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={list.sort} onChange={list.changeSort} />
            </OptionSection>
          </OrgToolbar>
          {renderContent()}
          {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}
        </>
      )}
    </div>
  );
};
