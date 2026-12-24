import { useCallback, useMemo, useState } from 'react';
import { ArrowDownAZ, ArrowUpDown, Layers, ListChecks, ListOrdered, Plus, SearchX, type LucideIcon } from 'lucide-react';
import { COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, LoadIn, PageHeader, PageNav, useConfirm } from '../../../components';
import { OptionSection, OptionSegmented, OptionSelect } from '../../../components/optionsSheet';
import type { ChecklistTemplate, ChecklistTemplateTarget } from '../../../api/checklistTemplates';
import { useAuth } from '../../../context/AuthContext';
import { OrgToolbar } from '../directory/OrgToolbar';
import { useOrgList } from '../directory/useOrgList';
import { useChecklistTemplatesQuery, useDeleteChecklistTemplateMutation, useDepartmentsQuery } from '../hook';
import { ChecklistTemplateForm } from './ChecklistTemplateForm';
import { TemplateCard } from './TemplateCard';
import { TARGET_ICON, TARGET_LABEL } from './templateTarget';

type TemplateRow = ChecklistTemplate & { departmentName: string; isActive: true };
type SortKey = 'name' | 'steps';
type TargetFilter = 'all' | ChecklistTemplateTarget;

const SORT_LABEL: Record<SortKey, string> = { name: 'Name A-Z', steps: 'Steps, most first' };
const SORT_ICON: Record<SortKey, LucideIcon> = { name: ArrowDownAZ, steps: ListOrdered };
const SORTERS: Record<SortKey, ((a: TemplateRow, b: TemplateRow) => number) | null> = {
  name: null,
  steps: (a, b) => b.items.length - a.items.length,
};
const NOUN = ['template', 'templates'] as const;
const matches = (t: TemplateRow, needle: string) => [t.name, t.departmentName, ...t.items.map((i) => i.label)].some((text) => text.toLowerCase().includes(needle));

type Editing = { template?: ChecklistTemplate; copy?: boolean };

export const ChecklistTemplateList = () => {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [target, setTarget] = useState<TargetFilter>('all');
  const [editing, setEditing] = useState<Editing | null>(null);
  const { data, isPending, isError, refetch } = useChecklistTemplatesQuery();
  const { data: departments } = useDepartmentsQuery();
  const { mutate: deleteTemplate, isPending: isDeleting, variables: deletingId } = useDeleteChecklistTemplateMutation();

  const rows = useMemo<TemplateRow[]>(() => {
    const names = new Map(departments?.map((d) => [d.id, d.name]));
    return (data ?? []).map((t) => ({ ...t, isActive: true, departmentName: (t.departmentId && names.get(t.departmentId)) || 'Every department' }));
  }, [data, departments]);
  const counts = { all: rows.length, TASK: rows.filter((t) => t.appliesTo === 'TASK').length, TICKET: rows.filter((t) => t.appliesTo === 'TICKET').length };
  const list = useOrgList({
    items: useMemo(() => (target === 'all' ? rows : rows.filter((t) => t.appliesTo === target)), [rows, target]),
    matches,
    sorters: SORTERS,
    noun: NOUN,
    scope: { active: target !== 'all', clear: () => setTarget('all'), total: rows.length },
  });

  const openNew = () => setEditing({});
  const openEdit = useCallback((template: ChecklistTemplate) => setEditing({ template }), []);
  const openCopy = useCallback((template: ChecklistTemplate) => setEditing({ template, copy: true }), []);
  const handleDelete = useCallback(async (template: ChecklistTemplate) => {
    const ok = await confirm({
      title: `Delete "${template.name}"?`,
      description: 'The template and its steps are removed for good. Tasks and tickets that already use it keep theirs.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) deleteTemplate(template.id);
  }, [confirm, deleteTemplate]);
  const canDelete = user?.role === 'ADMIN';

  const renderContent = () => {
    if (isPending) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: 6 }, (_, i) => <CompactCardSkeleton key={i} square facts={2} />)}
      </div>
    );
    if (isError) return <InlineError message="We couldn't load the task templates. Check your connection and try again." onRetry={() => refetch()} />;
    if (rows.length === 0) return (
      <EmptyState
        icon={ListChecks}
        title="No templates yet"
        description="Write the steps once, then add them to any task or ticket."
        action={{ label: 'New template', icon: Plus, onClick: openNew }}
      />
    );
    if (list.filtered.length === 0) return (
      <EmptyState icon={SearchX} title="No templates match" description="Try a different search or clear the filters." action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }} />
    );
    return (
      <LoadIn className={COMPACT_GRID}>
        {list.pageItems.map((t) => (
          <TemplateCard
            key={t.id}
            template={t}
            departmentName={t.departmentName}
            busy={isDeleting && deletingId === t.id}
            onEdit={openEdit}
            onCopy={openCopy}
            onDelete={canDelete ? handleDelete : undefined}
          />
        ))}
      </LoadIn>
    );
  };

  return (
    <div className="flex w-full flex-col gap-3 pt-2.5 max-md:pb-20">
      <PageHeader icon={ListChecks} title="Task Templates" />

      <OrgToolbar searchLabel="Search templates" searchPlaceholder="Search name or step" {...list.toolbar} newLabel="New template" onNew={openNew}>
        <OptionSection icon={Layers} label="Used on">
          <OptionSegmented
            options={[
              { value: 'all', label: `All ${counts.all}`, icon: Layers, tone: 'bg-primary-600' },
              { value: 'TASK', label: `${TARGET_LABEL.TASK} ${counts.TASK}`, icon: TARGET_ICON.TASK, tone: 'bg-vivid-sky' },
              { value: 'TICKET', label: `${TARGET_LABEL.TICKET} ${counts.TICKET}`, icon: TARGET_ICON.TICKET, tone: 'bg-gold-deep' },
            ]}
            value={target}
            onChange={setTarget}
          />
        </OptionSection>
        <OptionSection icon={ArrowUpDown} label="Sort by">
          <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {renderContent()}
      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {editing && <ChecklistTemplateForm template={editing.template} copy={editing.copy} onClose={() => setEditing(null)} />}
    </div>
  );
};
