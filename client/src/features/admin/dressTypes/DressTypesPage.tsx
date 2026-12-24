import { useCallback, useState } from 'react';
import { ArrowDownAZ, ClipboardCheck, Plus, SearchX, Shirt, Users, type LucideIcon } from 'lucide-react';
import { COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, LoadIn, PageHeader, PageNav, useConfirm } from '../../../components';
import { OptionSection, OptionSelect } from '../../../components/optionsSheet';
import type { DressType } from '../../../api/dressTypes';
import { OrgStatusSection, OrgToolbar } from '../directory/OrgToolbar';
import { useOrgList } from '../directory/useOrgList';
import { peopleCount } from '../users/userDisplay';
import { DressTypeCard } from './DressTypeCard';
import { DressTypeFormDialog } from './DressTypeFormDialog';
import { useDeleteDressTypeMutation, useDressTypesQuery, useUpdateDressTypeMutation } from './hook';

type SortKey = 'name' | 'people' | 'audits';
const SORT_LABEL: Record<SortKey, string> = { name: 'Name A-Z', people: 'People, most first', audits: 'Audit questions, most first' };
const SORT_ICON: Record<SortKey, LucideIcon> = { name: ArrowDownAZ, people: Users, audits: ClipboardCheck };
const SORTERS: Record<SortKey, ((a: DressType, b: DressType) => number) | null> = {
  name: null,
  people: (a, b) => b.peopleCount - a.peopleCount,
  audits: (a, b) => b.auditQuestionCount - a.auditQuestionCount,
};

const NOUN = ['type', 'types'] as const;
const NO_TYPES: readonly DressType[] = [];
const matches = (type: DressType, needle: string) => type.name.toLowerCase().includes(needle);

/** null: closed. "new": an empty form. */
type Editing = DressType | 'new' | null;

export const DressTypesPage = () => {
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Editing>(null);

  const { data, isPending, isError, refetch } = useDressTypesQuery();
  const list = useOrgList({ items: data ?? NO_TYPES, matches, sorters: SORTERS, noun: NOUN });
  const updateMut = useUpdateDressTypeMutation();
  const deleteMut = useDeleteDressTypeMutation();
  const { mutate: updateType } = updateMut;
  const { mutate: deleteType } = deleteMut;
  const busyId = updateMut.isPending ? updateMut.variables?.id : deleteMut.isPending ? deleteMut.variables : undefined;

  const toggleActive = useCallback(async (type: DressType) => {
    if (type.isActive) {
      const ok = await confirm({
        title: `Turn off ${type.name}?`,
        description: 'It stops showing in the pickers. People who have it and its lists on audit questions stay as they are.',
        confirmLabel: 'Turn off',
        variant: 'danger',
      });
      if (!ok) return;
    }
    updateType({ id: type.id, payload: { isActive: !type.isActive } });
  }, [confirm, updateType]);

  const handleDelete = useCallback(async (type: DressType) => {
    if (type.peopleCount > 0) {
      const held = `${peopleCount(type.peopleCount)} still ${type.peopleCount === 1 ? 'has' : 'have'} ${type.name}. Change their dress type on the People page first.`;
      if (type.isActive) {
        const ok = await confirm({
          title: `${type.name} is in use`,
          description: `${held} Or turn it off to hide it from the pickers.`,
          confirmLabel: 'Turn off instead',
          cancelLabel: 'Close',
        });
        if (ok) updateType({ id: type.id, payload: { isActive: false } });
      } else {
        await confirm({ title: `${type.name} is in use`, description: held, confirmLabel: 'Got it', cancelLabel: 'Close' });
      }
      return;
    }
    const questions = type.auditQuestionCount;
    const ok = await confirm({
      title: `Delete ${type.name}?`,
      description: questions > 0
        ? `${type.name} is on ${questions} audit ${questions === 1 ? 'question' : 'questions'}. Their list for it is lost. This cannot be undone.`
        : 'Nobody has this type and no audit question uses it. This cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) deleteType(type.id);
  }, [confirm, updateType, deleteType]);

  const renderContent = () => {
    if (isPending) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: 6 }, (_, i) => <CompactCardSkeleton key={i} square facts={2} score={false} />)}
      </div>
    );
    if (!data) return <InlineError message="We couldn't load the dress types. Check your connection and try again." onRetry={() => refetch()} />;
    if (data.length === 0) return (
      <EmptyState
        icon={Shirt}
        title="No dress types yet"
        description="Add a type like Saree or Coat and pant, then give it a list of items on an audit question."
        action={{ label: 'New type', icon: Plus, onClick: () => setEditing('new') }}
      />
    );
    if (list.filtered.length === 0) return (
      <EmptyState icon={SearchX} title="No types match" description="Try a different search or clear the filters." action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }} />
    );
    return (
      <LoadIn className={COMPACT_GRID}>
        {list.pageItems.map((type) => (
          <DressTypeCard key={type.id} type={type} busy={busyId === type.id} onToggleActive={toggleActive} onEdit={setEditing} onDelete={handleDelete} />
        ))}
      </LoadIn>
    );
  };

  return (
    <div className="flex w-full flex-col gap-3 pt-2.5 max-md:pb-20">
      <PageHeader icon={Shirt} title="Dress Types" />

      <OrgToolbar searchLabel="Search dress types" searchPlaceholder="Search dress types" {...list.toolbar} newLabel="New type" onNew={() => setEditing('new')}>
        <OrgStatusSection value={list.status} onChange={list.changeStatus} counts={list.statusCounts} />
        <OptionSection icon={ArrowDownAZ} label="Sort by">
          <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {isError && data && <InlineError message="We couldn't refresh the dress types. Showing the last list we loaded." onRetry={() => refetch()} />}
      {renderContent()}
      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {editing && <DressTypeFormDialog onClose={() => setEditing(null)} dressType={editing === 'new' ? undefined : editing} />}
    </div>
  );
};
